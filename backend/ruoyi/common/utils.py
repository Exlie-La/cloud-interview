#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""通用工具函数。"""
from datetime import datetime

from .constants import ALLOW_LOCALHOST, CORS_ORIGINS, LOCAL_ORIGIN_RE


def now_iso():
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def cors_origin(origin):
    if not origin:
        return None
    normalized = origin.strip().rstrip("/")
    if normalized in CORS_ORIGINS:
        return normalized
    if ALLOW_LOCALHOST and LOCAL_ORIGIN_RE.match(normalized):
        return normalized
    return None
