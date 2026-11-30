#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把旧 SQLite（data/interview.db）数据迁移到 PostgreSQL。

使用前先准备一个空的 PostgreSQL 数据库，并设置连接：
    set DATABASE_URL=postgresql://cloud:cloud123@127.0.0.1:5432/cloud_interview
    python backend/migrate_sqlite_to_pg.py

脚本会先建表/导入题库/新闻种子，再把 SQLite 中的账号、面试记录、错题、
AI 配置复制过去。已有记录按主键或唯一键跳过，不会重复插入。
"""
import argparse
import os
import sqlite3
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "backend"))


def load_env_file():
    path = ROOT / ".env"
    if not path.exists():
        return
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = value


load_env_file()

parser = argparse.ArgumentParser(description="SQLite -> PostgreSQL 数据迁移")
parser.add_argument("--sqlite", default=str(ROOT / "data" / "interview.db"))
parser.add_argument("--url", default="", help="PostgreSQL 连接串；不填则读 .env / DATABASE_URL")
args = parser.parse_args()
if args.url:
    os.environ["DATABASE_URL"] = args.url
os.environ["DB_BACKEND"] = "postgres"

import db as database  # noqa: E402
from db import connect  # noqa: E402
from backend.ruoyi.common.constants import DB_PATH  # noqa: E402
from backend.ruoyi.framework.database import init_db  # noqa: E402


def sqlite_rows(conn, table):
    cur = conn.execute("SELECT * FROM %s" % table)
    cols = [d[0] for d in cur.description]
    return cols, cur.fetchall()


def main():
    if not database.is_postgres():
        print("未配置 PostgreSQL 连接，请设置 DATABASE_URL")
        return 1
    if not Path(args.sqlite).exists():
        print("找不到 SQLite 文件：%s" % args.sqlite)
        return 1

    print("[migrate] 初始化 PostgreSQL 表结构与种子数据")
    init_db(reset=False)

    src = sqlite3.connect(args.sqlite)
    src.row_factory = sqlite3.Row
    dst = connect(DB_PATH)
    try:
        # 账号先清空，保留旧库中的 id，避免 sessions.client='u<id>' 对不上
        user_cols, users = sqlite_rows(src, "users")
        if users:
            dst.execute("DELETE FROM users")
            sql = "INSERT INTO users(%s) VALUES(%s) ON CONFLICT DO NOTHING" % (
                ",".join(user_cols), ",".join("?" for _ in user_cols))
            for row in users:
                dst.execute(sql, tuple(row[c] for c in user_cols))

        # 其余表按主键/唯一键幂等写入。auth_tokens 不迁移：
        # 旧包里的登录令牌不应跟着数据库复制到新环境，用户重新登录即可。
        valid_sessions = {row["id"] for row in src.execute("SELECT id FROM sessions")}
        for table in ("modules", "questions", "custom_banks", "sessions", "session_items",
                      "answers", "wrongbook", "followup_answers", "news", "ai_settings"):
            try:
                cols, rows = sqlite_rows(src, table)
            except sqlite3.OperationalError:
                continue
            if table in ("session_items", "answers"):
                rows = [row for row in rows if row["session_id"] in valid_sessions]
            if table == "followup_answers":
                rows = [row for row in rows if row["session_id"] in valid_sessions]
            sql = "INSERT INTO %s(%s) VALUES(%s) ON CONFLICT DO NOTHING" % (
                table, ",".join(cols), ",".join("?" for _ in cols))
            for row in rows:
                dst.execute(sql, tuple(row[c] for c in cols))
            print("[migrate] %-14s %d 条" % (table, len(rows)))

        if users:
            dst.execute(
                "SELECT setval(pg_get_serial_sequence('users','id'), "
                "COALESCE((SELECT MAX(id) FROM users), 1), true)")
        dst.commit()
    finally:
        try:
            src.close()
        finally:
            dst.close()
    print("[migrate] 完成")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
