#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""若依式 Controller：auth_controller。"""
from backend.ruoyi.common.api import *  # noqa: F401,F403


class AuthController:

    def _import_guest_data(self, user_id):
        """登录/注册后，把同一浏览器里的游客会话与错题归并到账号。

        游客 client 由前端 localStorage 生成，登录前保存在 X-Client-Id 请求头。
        登录成功时服务端仍能读到该请求头，因此可以在签发 token 前完成归并；
        这样刷新报告、记录页和错题本都能看到刚才那轮游客练习。
        """
        guest = client_of(self, {})
        if not guest or guest == "anon" or guest.startswith("u"):
            return {"sessions": 0, "wrongs": 0}
        target = "u%d" % user_id
        conn = connect()
        try:
            session_ids = [r["id"] for r in conn.execute(
                "SELECT id FROM sessions WHERE client=?", (guest,)).fetchall()]
            wrongs = conn.execute(
                "SELECT question_id,created_at,last_picked,last_text,last_correct,last_at,wrong_count "
                "FROM wrongbook WHERE client=?", (guest,)).fetchall()
            if session_ids:
                conn.execute("UPDATE sessions SET client=? WHERE client=?", (target, guest))
                conn.execute(
                    "UPDATE followup_answers SET owner_id=? WHERE session_id IN (%s)" %
                    ",".join("?" for _ in session_ids), tuple([user_id] + session_ids))
            for w in wrongs:
                conn.execute(
                    "INSERT INTO wrongbook(client,question_id,created_at,last_picked,last_text,"
                    "last_correct,last_at,wrong_count) VALUES(?,?,?,?,?,?,?,?) "
                    "ON CONFLICT(client,question_id) DO NOTHING",
                    (target, w["question_id"], w["created_at"], w["last_picked"] or "[]",
                     w["last_text"] or "", w["last_correct"], w["last_at"],
                     w["wrong_count"] or 1))
            if wrongs:
                conn.execute("DELETE FROM wrongbook WHERE client=?", (guest,))
            conn.commit()
            return {"sessions": len(session_ids), "wrongs": len(wrongs)}
        finally:
            conn.close()


    def get_me(self):
        user = auth_user(self)
        return self.send_json({"ok": True, "data": {"authenticated": bool(user), "user": user}})

    def register_user(self):
        body = self.read_json()
        username = (body.get("username") or "").strip()
        password = body.get("password") or ""
        if not re.match(r"^[A-Za-z0-9_\-\u4e00-\u9fa5]{2,20}$", username):
            raise ApiError("用户名需为 2-20 位中文、字母、数字、下划线或短横线")
        if not 6 <= len(password) <= 128:
            raise ApiError("密码长度需为 6-128 位")
        salt, digest = hash_password(password)
        conn = connect()
        try:
            existing = conn.execute("SELECT id FROM users WHERE username=?", (username,)).fetchone()
            if existing:
                raise ApiError("用户名已被注册", 409)
            cur = conn.execute("INSERT INTO users(username,salt,password_hash,created_at) VALUES(?,?,?,?) RETURNING id",
                               (username, salt, digest, now_iso()))
            user_id = cur.fetchone()["id"]
            conn.commit()
            user = {"id": user_id, "username": username, "role": "user",
                    "is_active": True, "created_at": now_iso(),
                    "nickname": "", "email": "", "bio": ""}
        finally:
            conn.close()
        token = self.issue_token(user_id)
        imported = self._import_guest_data(user_id)
        self.send_json({"ok": True, "data": {"user": user, "guest_imported": imported}},
                       headers=[("Set-Cookie", self.cookie_header(token))])

    def login_user(self):
        body = self.read_json()
        username = (body.get("username") or "").strip()
        password = body.get("password") or ""
        conn = connect()
        try:
            row = conn.execute("SELECT * FROM users WHERE username=?", (username,)).fetchone()
            if not row:
                raise ApiError("用户名或密码错误", 401)
            _, digest = hash_password(password, row["salt"])
            if not hmac.compare_digest(digest, row["password_hash"]):
                raise ApiError("用户名或密码错误", 401)
            if not row["is_active"]:
                raise ApiError("该账号已被停用，请联系管理员", 403)
            user = {"id": row["id"], "username": row["username"], "role": row["role"] or "user",
                    "is_active": bool(row["is_active"]), "created_at": row["created_at"],
                    "nickname": row["nickname"] or "", "email": row["email"] or "", "bio": row["bio"] or ""}
        finally:
            conn.close()
        token = self.issue_token(user["id"])
        imported = self._import_guest_data(user["id"])
        self.send_json({"ok": True, "data": {"user": user, "guest_imported": imported}},
                       headers=[("Set-Cookie", self.cookie_header(token))])

    def logout_user(self):
        token = cookie_value(self, "ci_token")
        if token:
            conn = connect()
            try:
                conn.execute("DELETE FROM auth_tokens WHERE token=?", (token,))
                conn.commit()
            finally:
                conn.close()
        self._auth_user_cache = None
        self.send_json({"ok": True, "data": {"authenticated": False}},
                       headers=[("Set-Cookie", self.cookie_header("", 0))])
