#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""数据库连接、建表与初始化（对应若依 framework 层）。"""
import json
import os
import secrets

from backend import db as database
from backend.ruoyi.common.constants import DATA_DIR, DB_PATH, SEED_PATH
from backend.ruoyi.common.crypto import hash_password
from backend.ruoyi.common.utils import now_iso
from backend.ruoyi.interview.service.news_service import seed_news


def connect():
    return database.connect(DB_PATH)


def using_postgres():
    return database.is_postgres()
SCHEMA = """
CREATE TABLE IF NOT EXISTS modules (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    en TEXT,
    description TEXT,
    notes TEXT
);
CREATE TABLE IF NOT EXISTS questions (
    id TEXT PRIMARY KEY,
    module TEXT NOT NULL,
    level INTEGER NOT NULL DEFAULT 1,
    type TEXT NOT NULL,
    question TEXT NOT NULL,
    options TEXT NOT NULL DEFAULT '[]',
    answer TEXT NOT NULL DEFAULT '[]',
    keypoints TEXT NOT NULL DEFAULT '[]',
    explain TEXT DEFAULT '',
    owner_id INTEGER NOT NULL DEFAULT 0,
    source TEXT NOT NULL DEFAULT 'official',
    parent_id TEXT NOT NULL DEFAULT '',
    origin_session TEXT NOT NULL DEFAULT '',
    bank_id TEXT NOT NULL DEFAULT '',
    reference_answer TEXT NOT NULL DEFAULT '',
    created_at TEXT,
    updated_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_questions_module ON questions(module);
CREATE TABLE IF NOT EXISTS custom_banks (
    id TEXT PRIMARY KEY,
    owner_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    created_at TEXT,
    updated_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_custom_banks_owner ON custom_banks(owner_id);
CREATE TABLE IF NOT EXISTS followup_answers (
    session_id TEXT NOT NULL,
    question_id TEXT NOT NULL,
    owner_id INTEGER NOT NULL DEFAULT 0,
    text TEXT NOT NULL DEFAULT '',
    ai_score REAL,
    ai_comment TEXT NOT NULL DEFAULT '',
    updated_at TEXT,
    PRIMARY KEY (session_id, question_id)
);
CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    client TEXT NOT NULL,
    mode TEXT NOT NULL,
    module TEXT,
    level TEXT,
    total INTEGER,
    started_at TEXT,
    started_ts REAL,
    finished_at TEXT,
    finished_ts REAL,
    score INTEGER,
    used_sec INTEGER,
    ai_summary TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS session_items (
    session_id TEXT NOT NULL,
    ord INTEGER NOT NULL,
    question_id TEXT NOT NULL,
    PRIMARY KEY (session_id, ord),
    FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS answers (
    session_id TEXT NOT NULL,
    question_id TEXT NOT NULL,
    picked TEXT,
    self_assessment TEXT,
    text TEXT NOT NULL DEFAULT '',
    correct INTEGER,
    score REAL,
    ai_score REAL,
    ai_comment TEXT NOT NULL DEFAULT '',
    scored_by TEXT NOT NULL DEFAULT '',
    answered_at TEXT,
    PRIMARY KEY (session_id, question_id),
    FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS wrongbook (
    client TEXT NOT NULL,
    question_id TEXT NOT NULL,
    created_at TEXT,
    last_picked TEXT NOT NULL DEFAULT '[]',
    last_text TEXT NOT NULL DEFAULT '',
    last_correct INTEGER,
    last_at TEXT,
    wrong_count INTEGER NOT NULL DEFAULT 1,
    PRIMARY KEY (client, question_id)
);
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    salt TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user',
    is_active INTEGER NOT NULL DEFAULT 1,
    nickname TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    bio TEXT NOT NULL DEFAULT '',
    created_at TEXT
);
CREATE TABLE IF NOT EXISTS auth_tokens (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    created_at TEXT,
    expires_ts REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_auth_tokens_user ON auth_tokens(user_id);
CREATE TABLE IF NOT EXISTS news (
    id TEXT PRIMARY KEY,
    date TEXT NOT NULL,
    published_at TEXT NOT NULL,
    title TEXT NOT NULL,
    summary TEXT DEFAULT '',
    source TEXT DEFAULT '',
    url TEXT DEFAULT '',
    category TEXT DEFAULT '',
    fetched_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_news_date ON news(date);
CREATE TABLE IF NOT EXISTS ai_settings (
    user_id INTEGER PRIMARY KEY,
    base_url TEXT NOT NULL,
    api_key TEXT DEFAULT '',
    model TEXT NOT NULL,
    updated_at TEXT
);
"""


PG_TABLES = [
    "followup_answers", "session_items", "answers", "sessions", "wrongbook", "auth_tokens",
    "ai_settings", "news", "custom_banks", "questions", "modules", "users",
]


def init_db(reset=False):
    os.makedirs(DATA_DIR, exist_ok=True)
    if reset and not using_postgres() and os.path.exists(DB_PATH):
        os.remove(DB_PATH)
    conn = connect()
    if reset and using_postgres():
        for table in PG_TABLES:
            conn.execute("DROP TABLE IF EXISTS %s CASCADE" % table)
    conn.executescript(SCHEMA)
    # 旧库迁移：补角色与停用状态，并把内置 admin 提升为管理员
    if using_postgres():
        cols = {r["column_name"] for r in conn.execute(
            "SELECT column_name FROM information_schema.columns "
            "WHERE table_schema='public' AND table_name='users'").fetchall()}
    else:
        cols = {r["name"] for r in conn.execute("PRAGMA table_info(users)").fetchall()}
    if "role" not in cols:
        conn.execute("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user'")
    if "is_active" not in cols:
        conn.execute("ALTER TABLE users ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1")
    for col in ("nickname", "email", "bio"):
        if col not in cols:
            conn.execute("ALTER TABLE users ADD COLUMN %s TEXT NOT NULL DEFAULT ''" % col)
    conn.execute("UPDATE users SET role='admin' WHERE username='admin' AND role='user'")
    conn.execute("UPDATE users SET role='user' WHERE role IS NULL OR role NOT IN ('admin','user')")
    conn.execute("UPDATE users SET is_active=1 WHERE is_active IS NULL OR is_active NOT IN (0,1)")
    # 空库或没有任何启用管理员时，保证仍有一个可登录的管理员入口
    if not conn.execute("SELECT 1 FROM users WHERE role='admin' AND is_active=1").fetchone():
        row = conn.execute("SELECT id FROM users WHERE username='admin'").fetchone()
        if row:
            conn.execute("UPDATE users SET role='admin', is_active=1 WHERE id=?", (row["id"],))
        else:
            # 新库首次启动不再写入固定默认口令，改为一次性随机口令。
            alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789"
            initial_password = "".join(secrets.choice(alphabet) for _ in range(20))
            salt, digest = hash_password(initial_password)
            conn.execute(
                "INSERT INTO users(username,salt,password_hash,role,is_active,created_at) "
                "VALUES(?,?,?,?,?,?)", ("admin", salt, digest, "admin", 1, now_iso()))
            print("[init] 首次启动已创建管理员账号 admin。", flush=True)
            print("[init] 初始口令：%s" % initial_password, flush=True)
            print("[init] 口令只显示这一次，请登录后在“账号设置”中修改。", flush=True)
    # 题库归属迁移：0 表示公共题库，其他值表示该账号的私有题库。
    if using_postgres():
        qcols = {r["column_name"] for r in conn.execute(
            "SELECT column_name FROM information_schema.columns "
            "WHERE table_schema='public' AND table_name='questions'").fetchall()}
    else:
        qcols = {r["name"] for r in conn.execute("PRAGMA table_info(questions)").fetchall()}
    if "owner_id" not in qcols:
        conn.execute("ALTER TABLE questions ADD COLUMN owner_id INTEGER NOT NULL DEFAULT 0")
    if "source" not in qcols:
        conn.execute("ALTER TABLE questions ADD COLUMN source TEXT NOT NULL DEFAULT 'official'")
    if "parent_id" not in qcols:
        conn.execute("ALTER TABLE questions ADD COLUMN parent_id TEXT NOT NULL DEFAULT ''")
    if "origin_session" not in qcols:
        conn.execute("ALTER TABLE questions ADD COLUMN origin_session TEXT NOT NULL DEFAULT ''")
    # 自定义题库：题目仍属于本人，只额外记录一个可增删的分组 id。
    if "bank_id" not in qcols:
        conn.execute("ALTER TABLE questions ADD COLUMN bank_id TEXT NOT NULL DEFAULT ''")
    # 真实模拟题需要一段可直接朗读的参考答案，而不只是评分要点。
    if "reference_answer" not in qcols:
        conn.execute("ALTER TABLE questions ADD COLUMN reference_answer TEXT NOT NULL DEFAULT ''")
    # 简答题正文也随作答一起保存，刷新页面后才能恢复“已写内容”。
    if using_postgres():
        acols = {r["column_name"] for r in conn.execute(
            "SELECT column_name FROM information_schema.columns "
            "WHERE table_schema='public' AND table_name='answers'").fetchall()}
    else:
        acols = {r["name"] for r in conn.execute("PRAGMA table_info(answers)").fetchall()}
    if "text" not in acols:
        conn.execute("ALTER TABLE answers ADD COLUMN text TEXT NOT NULL DEFAULT ''")
    # 真实模拟：AI 客观评分与评语；自评只作为对照保留。
    if "ai_score" not in acols:
        conn.execute("ALTER TABLE answers ADD COLUMN ai_score REAL")
    if "ai_comment" not in acols:
        conn.execute("ALTER TABLE answers ADD COLUMN ai_comment TEXT NOT NULL DEFAULT ''")
    if "scored_by" not in acols:
        conn.execute("ALTER TABLE answers ADD COLUMN scored_by TEXT NOT NULL DEFAULT ''")
    if using_postgres():
        scols = {r["column_name"] for r in conn.execute(
            "SELECT column_name FROM information_schema.columns "
            "WHERE table_schema='public' AND table_name='sessions'").fetchall()}
    else:
        scols = {r["name"] for r in conn.execute("PRAGMA table_info(sessions)").fetchall()}
    if "ai_summary" not in scols:
        conn.execute("ALTER TABLE sessions ADD COLUMN ai_summary TEXT NOT NULL DEFAULT ''")
    if using_postgres():
        fcols = {r["column_name"] for r in conn.execute(
            "SELECT column_name FROM information_schema.columns "
            "WHERE table_schema='public' AND table_name='followup_answers'").fetchall()}
    else:
        fcols = {r["name"] for r in conn.execute("PRAGMA table_info(followup_answers)").fetchall()}
    if "ai_score" not in fcols:
        conn.execute("ALTER TABLE followup_answers ADD COLUMN ai_score REAL")
    if "ai_comment" not in fcols:
        conn.execute("ALTER TABLE followup_answers ADD COLUMN ai_comment TEXT NOT NULL DEFAULT ''")
    # 错题本记录“最近一次作答”的快照，便于在错题里直接复盘当时的选项/文字。
    if using_postgres():
        wcols = {r["column_name"] for r in conn.execute(
            "SELECT column_name FROM information_schema.columns "
            "WHERE table_schema='public' AND table_name='wrongbook'").fetchall()}
    else:
        wcols = {r["name"] for r in conn.execute("PRAGMA table_info(wrongbook)").fetchall()}
    for col, ddl in (
        ("last_picked", "ALTER TABLE wrongbook ADD COLUMN last_picked TEXT NOT NULL DEFAULT '[]'"),
        ("last_text", "ALTER TABLE wrongbook ADD COLUMN last_text TEXT NOT NULL DEFAULT ''"),
        ("last_correct", "ALTER TABLE wrongbook ADD COLUMN last_correct INTEGER"),
        ("last_at", "ALTER TABLE wrongbook ADD COLUMN last_at TEXT"),
        ("wrong_count", "ALTER TABLE wrongbook ADD COLUMN wrong_count INTEGER NOT NULL DEFAULT 1"),
    ):
        if col not in wcols:
            conn.execute(ddl)
    conn.execute("UPDATE wrongbook SET last_picked='[]' WHERE last_picked IS NULL")
    conn.execute("UPDATE wrongbook SET last_text='' WHERE last_text IS NULL")
    conn.execute("UPDATE wrongbook SET wrong_count=1 WHERE wrong_count IS NULL")
    conn.execute("UPDATE answers SET text='' WHERE text IS NULL")
    conn.execute("UPDATE answers SET ai_comment='' WHERE ai_comment IS NULL")
    conn.execute("UPDATE answers SET scored_by='' WHERE scored_by IS NULL")
    conn.execute("UPDATE sessions SET ai_summary='' WHERE ai_summary IS NULL")
    conn.execute("UPDATE followup_answers SET ai_comment='' WHERE ai_comment IS NULL")
    conn.execute("UPDATE questions SET owner_id=0 WHERE owner_id IS NULL")
    conn.execute("UPDATE questions SET source='official' WHERE source IS NULL OR source=''")
    conn.execute("UPDATE questions SET parent_id='' WHERE parent_id IS NULL")
    conn.execute("UPDATE questions SET origin_session='' WHERE origin_session IS NULL")
    conn.execute("UPDATE questions SET bank_id='' WHERE bank_id IS NULL")
    conn.execute("UPDATE questions SET reference_answer='' WHERE reference_answer IS NULL")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_questions_owner ON questions(owner_id)")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_questions_parent ON questions(parent_id)")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_questions_bank ON questions(bank_id)")
    # 历史版本 AI 生成的题目原本混在公共题库里，迁移到内置 admin 的私有题库。
    admin_row = conn.execute("SELECT id FROM users WHERE username='admin'").fetchone()
    if admin_row:
        conn.execute("UPDATE questions SET owner_id=?, source='ai' WHERE owner_id=0 AND id LIKE 'ai-%'",
                     (admin_row["id"],))
    conn.commit()
    count = conn.execute("SELECT COUNT(*) FROM questions").fetchone()[0]
    if count == 0:
        with open(SEED_PATH, "r", encoding="utf-8") as f:
            seed = json.load(f)
        for m in seed.get("modules", []):
            conn.execute(
                "INSERT OR REPLACE INTO modules(id,name,en,description,notes) VALUES(?,?,?,?,?)",
                (m["id"], m["name"], m.get("en", ""), m.get("description", ""), json.dumps(m.get("notes", []), ensure_ascii=False)),
            )
        ts = now_iso()
        for q in seed.get("questions", []):
            conn.execute(
                "INSERT OR REPLACE INTO questions(id,module,level,type,question,options,answer,keypoints,explain,reference_answer,owner_id,source,created_at,updated_at) "
                "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (
                    q["id"], q["module"], int(q.get("level", 1)), q["type"], q["question"],
                    json.dumps(q.get("options", []), ensure_ascii=False),
                    json.dumps(q.get("answer", []), ensure_ascii=False),
                    json.dumps(q.get("keypoints", []), ensure_ascii=False),
                    q.get("explain", ""), q.get("reference_answer", ""), 0, "official", ts, ts,
                ),
            )
        conn.commit()
        print(f"[init] 已导入题库：{len(seed.get('questions', []))} 题")
    else:
        # 模块说明保持与种子同步（题目不动）
        if os.path.exists(SEED_PATH):
            with open(SEED_PATH, "r", encoding="utf-8") as f:
                seed = json.load(f)
            for m in seed.get("modules", []):
                conn.execute(
                    "INSERT OR IGNORE INTO modules(id,name,en,description,notes) VALUES(?,?,?,?,?)",
                    (m["id"], m["name"], m.get("en", ""), m.get("description", ""), json.dumps(m.get("notes", []), ensure_ascii=False)),
                )
            # 新版本新增的模块在旧库里没有题目时，只补该模块的种子题；
            # 不覆盖已有题目，避免把用户改过的内容冲掉。
            counts = {r["module"]: r["n"] for r in conn.execute("SELECT module, COUNT(*) n FROM questions GROUP BY module")}
            seed_questions = seed.get("questions", [])
            ts = now_iso()
            added = 0
            for m in seed.get("modules", []):
                if counts.get(m["id"], 0):
                    continue
                for q in seed_questions:
                    if q.get("module") != m["id"]:
                        continue
                    conn.execute(
                        "INSERT OR IGNORE INTO questions(id,module,level,type,question,options,answer,keypoints,explain,reference_answer,owner_id,source,created_at,updated_at) "
                        "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                        (
                            q["id"], q["module"], int(q.get("level", 1)), q["type"], q["question"],
                            json.dumps(q.get("options", []), ensure_ascii=False),
                            json.dumps(q.get("answer", []), ensure_ascii=False),
                            json.dumps(q.get("keypoints", []), ensure_ascii=False),
                            q.get("explain", ""), q.get("reference_answer", ""), 0, "official", ts, ts,
                        ),
                    )
                    added += 1
            conn.commit()
            if added:
                print(f"[init] 已补齐新模块题目：{added} 题")
    seed_news(conn)
    # 补齐真实模拟题的参考答案：只填空值，不覆盖管理员已改过的内容。
    if os.path.exists(SEED_PATH):
        with open(SEED_PATH, "r", encoding="utf-8") as f:
            seed = json.load(f)
        for q in seed.get("questions", []):
            ref = (q.get("reference_answer") or "").strip()
            if ref:
                conn.execute(
                    "UPDATE questions SET reference_answer=? WHERE id=? AND "
                    "COALESCE(reference_answer,'')=''", (ref, q["id"]))
        conn.commit()
    conn.close()


