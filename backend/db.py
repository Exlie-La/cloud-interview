#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""数据库适配层：PostgreSQL（pg8000 纯 Python 驱动）/ SQLite。

对外暴露的接口与原来的 sqlite3.Connection 基本一致：
    conn.execute(sql, params) -> cursor
    cursor.fetchone() / fetchall() / 迭代
    conn.commit() / rollback() / close() / executescript(sql)

PostgreSQL 通过环境变量启用：
    DATABASE_URL=postgresql://user:password@host:5432/dbname
或
    DB_BACKEND=postgres PGHOST=... PGPORT=... PGUSER=... PGPASSWORD=... PGDATABASE=...

没有配置 PostgreSQL 时自动使用 SQLite，保证本地单机仍然可以一键启动。
"""
import os
import re
import sqlite3
import sys
import threading
from urllib.parse import unquote, urlparse

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VENDOR_DIR = os.path.join(ROOT_DIR, "runtime", "python", "vendor")
if os.path.isdir(VENDOR_DIR) and VENDOR_DIR not in sys.path:
    # 便携版 Python 没有 pip/site-packages，pg8000 随包放在 vendor 目录
    sys.path.insert(0, VENDOR_DIR)

# PostgreSQL 下 INSERT OR REPLACE 需要知道每张表的冲突键
PG_CONFLICT_KEYS = {
    "modules": ["id"],
    "questions": ["id"],
    "answers": ["session_id", "question_id"],
    "followup_answers": ["session_id", "question_id"],
    "wrongbook": ["client", "question_id"],
    "news": ["id"],
    "ai_settings": ["user_id"],
    "users": ["id"],
    "auth_tokens": ["token"],
    "sessions": ["id"],
    "session_items": ["session_id", "ord"],
}

INSERT_OR_RE = re.compile(
    r"INSERT\s+OR\s+(REPLACE|IGNORE)\s+INTO\s+([A-Za-z_][A-Za-z0-9_]*)\s*(\([^)]*\))",
    re.I,
)


def env(name, default=""):
    return os.environ.get(name, default).strip()


def resolve_backend():
    """返回 postgres 或 sqlite。显式 DB_BACKEND 优先，其次看 PG 连接变量。"""
    explicit = env("DB_BACKEND").lower()
    if explicit in ("postgres", "postgresql", "pg"):
        return "postgres"
    if explicit in ("sqlite", "sqlite3"):
        return "sqlite"
    if env("DATABASE_URL") or env("PGHOST") or env("PGDATABASE"):
        return "postgres"
    return "sqlite"


def is_postgres():
    return resolve_backend() == "postgres"


def pg_config():
    """解析 DATABASE_URL 或 PG* 环境变量。"""
    url = env("DATABASE_URL")
    if url:
        parsed = urlparse(url)
        if parsed.scheme not in ("postgres", "postgresql"):
            raise RuntimeError("DATABASE_URL 必须是 postgresql:// 开头")
        return {
            "host": parsed.hostname or "127.0.0.1",
            "port": parsed.port or 5432,
            "user": unquote(parsed.username or "postgres"),
            "password": unquote(parsed.password or ""),
            "database": (parsed.path or "/cloud_interview").lstrip("/") or "cloud_interview",
        }
    return {
        "host": env("PGHOST", "127.0.0.1"),
        "port": int(env("PGPORT", "5432") or 5432),
        "user": env("PGUSER", "postgres"),
        "password": env("PGPASSWORD"),
        "database": env("PGDATABASE", "cloud_interview"),
    }


class Row(dict):
    """同时支持 row["name"] 和 row[0] 两种取值方式。"""

    def __getitem__(self, key):
        if isinstance(key, int):
            return list(self.values())[key]
        return super().__getitem__(key)


class PgCursor:
    def __init__(self, cursor):
        self._cur = cursor

    def _wrap(self, row):
        if row is None:
            return None
        if isinstance(row, dict):
            return Row(row)
        desc = self._cur.description or ()
        return Row((d[0], value) for d, value in zip(desc, row))

    def fetchone(self):
        return self._wrap(self._cur.fetchone())

    def fetchall(self):
        return [self._wrap(row) for row in self._cur.fetchall()]

    def __iter__(self):
        return iter(self.fetchall())

    @property
    def rowcount(self):
        return self._cur.rowcount

    @property
    def lastrowid(self):
        raise NotImplementedError("PostgreSQL 请使用 RETURNING id 获取自增主键")


class PgConnection:
    """带连接池的 PG 连接包装。

    每次 HTTP 请求都会 connect()/close()，而 pg8000 建连要 40ms 以上，
    所以把物理连接缓存在进程内复用；关闭时回滚并归还池子，而不是真正断开。
    """

    def __init__(self):
        try:
            import pg8000.dbapi as pg
        except ImportError as exc:  # pragma: no cover
            raise RuntimeError(
                "PostgreSQL 模式需要 pg8000 驱动；请执行 pip install pg8000，"
                "或使用项目自带的便携运行时。"
            ) from exc
        self._pg = pg
        cfg = pg_config()
        self._key = (cfg["host"], cfg["port"], cfg["user"], cfg["database"])
        self._closed = False
        self._raw = _pool_acquire(self._key, cfg, pg)

    def execute(self, sql, params=()):
        sql = translate_sql(sql)
        cursor = self._raw.cursor()
        cursor.execute(sql, tuple(params or ()))
        return PgCursor(cursor)

    def executescript(self, script):
        for statement in split_sql(script):
            self.execute(statement)

    def commit(self):
        self._raw.commit()

    def rollback(self):
        self._raw.rollback()

    def close(self):
        if self._closed:
            return
        self._closed = True
        raw, self._raw = self._raw, None
        if raw is None:
            return
        _pool_release(self._key, raw)

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc, tb):
        if exc_type is None:
            try:
                self.commit()
            except Exception:
                pass
        else:
            try:
                self.rollback()
            except Exception:
                pass
        self.close()
        return False


_POOL_LOCK = threading.Lock()
_POOL = []          # [(key, raw_conn)]
_POOL_MAX = 12
_POOL_ENABLED = os.environ.get("PG_POOL", "1") != "0"


def _pool_key_text(key):
    return "%s:%s/%s" % (key[0], key[1], key[3])


def _alive(raw):
    try:
        cur = raw.cursor()
        cur.execute("SELECT 1")
        cur.fetchall()
        return True
    except Exception:
        return False


def _drop(raw):
    try:
        raw.close()
    except Exception:
        pass


def _pool_acquire(key, cfg, pg):
    if not _POOL_ENABLED:
        return pg.connect(
            host=cfg["host"], port=cfg["port"], user=cfg["user"],
            password=cfg["password"], database=cfg["database"], timeout=10,
        )
    while True:
        raw = None
        with _POOL_LOCK:
            if _POOL:
                pooled_key, pooled_raw = _POOL.pop()
            else:
                pooled_key, pooled_raw = None, None
        if pooled_raw is None:
            break
        if pooled_key == key and _alive(pooled_raw):
            return pooled_raw
        _drop(pooled_raw)
    try:
        return pg.connect(
            host=cfg["host"], port=cfg["port"], user=cfg["user"],
            password=cfg["password"], database=cfg["database"], timeout=10,
        )
    except Exception as exc:  # pragma: no cover
        raise RuntimeError(
            "连接 PostgreSQL 失败（%s）：%s" % (_pool_key_text(key), exc)
        ) from exc


def _pool_release(key, raw):
    try:
        raw.rollback()
    except Exception:
        _drop(raw)
        return
    if not _POOL_ENABLED:
        _drop(raw)
        return
    with _POOL_LOCK:
        if len(_POOL) < _POOL_MAX:
            _POOL.append((key, raw))
            return
    _drop(raw)



def connect(db_path):
    if resolve_backend() == "postgres":
        return PgConnection()
    conn = sqlite3.connect(db_path, timeout=10)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def split_sql(script):
    """按分号拆分 DDL；schema 中没有分号字符串，安全。"""
    return [part.strip() for part in script.split(";") if part.strip()]


def _replace_insert_or(sql):
    match = INSERT_OR_RE.search(sql)
    if not match:
        return sql
    action, table, col_group = match.group(1).upper(), match.group(2), match.group(3)
    columns = [c.strip() for c in col_group.strip("()").split(",") if c.strip()]
    prefix = sql[: match.start()] + "INSERT INTO %s%s" % (table, col_group)
    suffix = sql[match.end():]
    base = prefix + suffix
    if action == "IGNORE":
        return base + " ON CONFLICT DO NOTHING"

    keys = PG_CONFLICT_KEYS.get(table.lower(), columns[:1])
    updates = [c for c in columns if c not in keys]
    if updates:
        conflict = ", ".join(keys)
        set_clause = ", ".join("%s=EXCLUDED.%s" % (c, c) for c in updates)
        return base + " ON CONFLICT (%s) DO UPDATE SET %s" % (conflict, set_clause)
    return base + " ON CONFLICT DO NOTHING" + suffix


def translate_sql(sql):
    """把 SQLite 写法翻译为 PostgreSQL 可执行写法。"""
    sql = re.sub(r"INTEGER\s+PRIMARY\s+KEY\s+AUTOINCREMENT", "SERIAL PRIMARY KEY", sql, flags=re.I)
    sql = re.sub(r"ORDER\s+BY\s+rowid", "ORDER BY id", sql, flags=re.I)
    # PRAGMA foreign_keys 在 PG 中不需要；table_info 由 server.py 分支处理
    if re.match(r"\s*PRAGMA\s+foreign_keys", sql, re.I):
        return "SELECT 1"
    sql = _replace_insert_or(sql)
    # sqlite 的 ? 占位符 -> pg8000 的 %s
    return sql.replace("?", "%s")
