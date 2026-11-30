#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""兼容入口：保留原有 `python backend/server.py` 启动方式。

实际分层代码位于 backend/ruoyi/：
  common/     常量、异常、安全、AI、工具
  framework/  数据库连接、HTTP 入口与路由
  system/     账号与用户管理
  interview/  面试、题库、错题、速查、新闻、AI 出题
"""
import os
import sys

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if ROOT_DIR not in sys.path:
    sys.path.insert(0, ROOT_DIR)

from backend.main import main  # noqa: E402

if __name__ == "__main__":
    main()
