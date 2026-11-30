#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""全局常量与路径配置（对应若依 common 层）。"""
import os
import re

BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ROOT_DIR = os.path.dirname(BACKEND_DIR)
DATA_DIR = os.path.join(ROOT_DIR, "data")
DB_PATH = os.path.join(DATA_DIR, "interview.db")
SEED_PATH = os.path.join(ROOT_DIR, "seed", "questions.json")
NEWS_SEED_PATH = os.path.join(ROOT_DIR, "seed", "news.json")

CORS_ORIGINS = [o.strip().rstrip("/") for o in os.environ.get("CORS_ORIGINS", "").split(",") if o.strip()]
ALLOW_LOCALHOST = os.environ.get("ALLOW_LOCALHOST", "1") != "0"
LOCAL_ORIGIN_RE = re.compile(r"^https?://(127\.0\.0\.1|localhost)(:\d+)?$", re.I)
COOKIE_SAMESITE = os.environ.get("COOKIE_SAMESITE", "Lax").strip() or "Lax"
COOKIE_SECURE = (
    os.environ.get("COOKIE_SECURE", "").strip().lower() in ("1", "true", "yes")
    or COOKIE_SAMESITE.lower() == "none"
)
LEVEL_NAMES = {"junior": "初级", "mid": "中级", "senior": "高级", "mix": "混合"}
