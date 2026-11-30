#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Common 层统一导出。

控制器按若依习惯只依赖 common/facade，避免每个模块重复维护底层 import。
"""
# 标准库模块也一并导出，保持控制器代码与拆分前一致。
import hashlib
import hmac
import json
import os
import random
import re
import sys
import time
import uuid
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from html import unescape
from http import HTTPStatus
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, unquote, urlparse
from urllib.request import Request, urlopen

from backend.ruoyi.common.ai import (  # noqa: F401
    _short_ai_error,
    ai_endpoint,
    call_ai_chat,
    extract_complete_json_objects,
    free_limit_wait,
    is_free_pollinations,
    mask_secret,
    normalize_ai_answer,
    normalize_ai_base,
    parse_ai_payload,
)
from backend.ruoyi.common.constants import (  # noqa: F401
    ALLOW_LOCALHOST,
    BACKEND_DIR,
    COOKIE_SAMESITE,
    COOKIE_SECURE,
    CORS_ORIGINS,
    DATA_DIR,
    DB_PATH,
    LEVEL_NAMES,
    NEWS_SEED_PATH,
    ROOT_DIR,
    SEED_PATH,
)
from backend.ruoyi.common.crypto import hash_password  # noqa: F401
from backend.ruoyi.common.exception import ApiError  # noqa: F401
from backend.ruoyi.common.security import (  # noqa: F401
    auth_user,
    can_edit_question,
    client_of,
    cookie_value,
    owner_of_client,
    visible_question_sql,
)
from backend.ruoyi.common.utils import cors_origin, now_iso  # noqa: F401
from backend.ruoyi.framework.database import connect, init_db, using_postgres  # noqa: F401
from backend.ruoyi.interview.domain.scoring import (  # noqa: F401
    knowledge_point,
    normalize_ai_score,
    parse_ai_assessment,
    parse_answer,
    score_answer,
)
from backend.ruoyi.interview.mapper.question_mapper import (  # noqa: F401
    load_modules,
    row_to_question,
)
from backend.ruoyi.interview.service.news_service import (  # noqa: F401
    LOCAL_TZ,
    NEWS_FEEDS,
    NEWS_MAX_PER_DAY,
    NEWS_REFRESH_STATE,
    classify_news,
    clean_text,
    contains_ai_word,
    fetch_ai_feed,
    news_today,
    parse_news_time,
    refresh_news,
    row_to_news,
    seed_news,
)
