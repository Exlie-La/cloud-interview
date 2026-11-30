#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""应用启动入口（对应若依 ruoyi-admin 启动层）。"""
import os
from pathlib import Path


def load_env_file():
    """读取项目根目录 .env，确保直接运行 backend/server.py 也能连 PostgreSQL。"""
    path = Path(__file__).resolve().parent.parent / ".env"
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

from backend.ruoyi.framework.web import main  # noqa: E402

if __name__ == "__main__":
    main()
