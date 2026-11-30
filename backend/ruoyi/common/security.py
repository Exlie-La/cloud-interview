#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""登录态、Cookie 与题库可见性规则。"""
import time

from backend.ruoyi.framework.database import connect
def cookie_value(handler, name):
    raw = handler.headers.get("Cookie") or ""
    for part in raw.split(";"):
        key, _, val = part.strip().partition("=")
        if key == name:
            return val
    return ""


def auth_user(handler):
    if hasattr(handler, "_auth_user_cache"):
        return handler._auth_user_cache
    token = cookie_value(handler, "ci_token")
    user = None
    if token:
        conn = connect()
        try:
            row = conn.execute(
                "SELECT u.id, u.username, u.role, u.is_active, u.created_at, "
                "u.nickname, u.email, u.bio "
                "FROM auth_tokens t JOIN users u ON t.user_id=u.id "
                "WHERE t.token=? AND t.expires_ts>? AND u.is_active=1", (token, time.time())).fetchone()
            if row:
                user = {"id": row["id"], "username": row["username"], "role": row["role"] or "user",
                        "is_active": bool(row["is_active"]), "created_at": row["created_at"],
                        "nickname": row["nickname"] or "", "email": row["email"] or "", "bio": row["bio"] or ""}
        finally:
            conn.close()
    handler._auth_user_cache = user
    return user


def client_of(handler, query):
    user = auth_user(handler)
    if user:
        return "u%d" % user["id"]
    cid = (query.get("client", [""])[0] or handler.headers.get("X-Client-Id") or "").strip()
    if len(cid) > 64 or any(ch not in "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_" for ch in cid):
        return "anon"
    # 登录账号的 client 固定是 u<id>，只由服务端从登录态推导。
    # 游客请求头若伪造 u4 这类值，会直接拿到对应账号的私有题库和会话写权限。
    if cid.startswith("u") and cid[1:].isdigit():
        return "anon"
    return cid or "anon"


def owner_of_client(client):
    """登录账号的数据 key 是 u<id>；游客或旧会话返回 None。"""
    client = (client or "").strip()
    if client.startswith("u") and client[1:].isdigit():
        return int(client[1:])
    return None


def visible_question_sql(alias="q", owner_id=None):
    """公共题库(owner_id=0) + 当前账号私有题库；游客只读公共题库。"""
    prefix = (alias + ".") if alias else ""
    if owner_id:
        return "(%sowner_id=0 OR %sowner_id=%d)" % (prefix, prefix, int(owner_id))
    return "(%sowner_id=0)" % prefix


def can_edit_question(row, user):
    """管理员可维护公共题库；任何账号只能维护自己的私有题目。"""
    if not row or not user:
        return False
    owner_id = int(row["owner_id"] or 0) if "owner_id" in row.keys() else 0
    if owner_id == 0:
        return user["role"] == "admin"
    return owner_id == int(user["id"])


