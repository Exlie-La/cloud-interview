#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""若依式 Controller：user_controller。"""
from backend.ruoyi.common.api import *  # noqa: F401,F403


class UserController:


    def get_user_profile(self):
        user = self.require_user()
        client = "u%d" % user["id"]
        conn = connect()
        try:
            counts = {
                "questions": conn.execute(
                    "SELECT COUNT(*) FROM questions WHERE owner_id=? AND COALESCE(parent_id,'')=''",
                    (user["id"],)).fetchone()[0],
                "wrong": conn.execute("SELECT COUNT(*) FROM wrongbook WHERE client=?", (client,)).fetchone()[0],
                "sessions": conn.execute("SELECT COUNT(*) FROM sessions WHERE client=? AND finished_ts IS NOT NULL", (client,)).fetchone()[0],
                "ai_configured": bool(conn.execute("SELECT 1 FROM ai_settings WHERE user_id=?", (user["id"],)).fetchone()),
            }
        finally:
            conn.close()
        self.send_json({"ok": True, "data": {"user": user, "counts": counts}})

    def save_user_profile(self):
        user = self.require_user()
        body = self.read_json()
        nickname = str(body.get("nickname") or "").strip()
        email = str(body.get("email") or "").strip()
        bio = str(body.get("bio") or "").strip()
        if len(nickname) > 30:
            raise ApiError("昵称最多 30 个字符")
        if len(email) > 120:
            raise ApiError("邮箱最多 120 个字符")
        if email and not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email):
            raise ApiError("邮箱格式不正确")
        if len(bio) > 300:
            raise ApiError("个人简介最多 300 个字符")
        conn = connect()
        try:
            conn.execute("UPDATE users SET nickname=?, email=?, bio=? WHERE id=?",
                         (nickname, email, bio, user["id"]))
            conn.commit()
        finally:
            conn.close()
        user = dict(user)
        user.update({"nickname": nickname, "email": email, "bio": bio})
        self._auth_user_cache = user
        self.send_json({"ok": True, "data": {"user": user}})

    def change_user_password(self):
        user = self.require_user()
        body = self.read_json()
        current = body.get("current_password") or ""
        new_password = body.get("new_password") or ""
        if not 6 <= len(new_password) <= 128:
            raise ApiError("新密码长度需为 6-128 位")
        conn = connect()
        try:
            row = conn.execute("SELECT salt,password_hash FROM users WHERE id=?", (user["id"],)).fetchone()
            _, digest = hash_password(current, row["salt"])
            if not hmac.compare_digest(digest, row["password_hash"]):
                raise ApiError("当前密码不正确", 403)
            salt, new_hash = hash_password(new_password)
            conn.execute("UPDATE users SET salt=?, password_hash=? WHERE id=?",
                         (salt, new_hash, user["id"]))
            # 改密后让其他设备的旧 Cookie 立即失效，仅给当前请求重新签发一个会话。
            conn.execute("DELETE FROM auth_tokens WHERE user_id=?", (user["id"],))
            conn.commit()
        finally:
            conn.close()
        token = self.issue_token(user["id"])
        self.send_json({"ok": True, "data": {"changed": True}},
                       headers=[("Set-Cookie", self.cookie_header(token))])

    def admin_users_list(self):
        conn = connect()
        try:
            rows = conn.execute(
                "SELECT u.id, u.username, u.role, u.is_active, u.created_at, "
                "(SELECT COUNT(*) FROM auth_tokens t WHERE t.user_id=u.id AND t.expires_ts>?) online_tokens, "
                "(SELECT COUNT(*) FROM sessions s WHERE s.client='u'||u.id) sessions "
                "FROM users u ORDER BY CASE WHEN u.role='admin' THEN 0 ELSE 1 END, u.id",
                (time.time(),)
            ).fetchall()
            users = [{
                "id": r["id"], "username": r["username"], "role": r["role"] or "user",
                "is_active": bool(r["is_active"]), "created_at": r["created_at"],
                "online": bool(r["online_tokens"]), "sessions": r["sessions"],
            } for r in rows]
            summary = {
                "total": len(users),
                "admins": sum(1 for u in users if u["role"] == "admin"),
                "active": sum(1 for u in users if u["is_active"]),
                "disabled": sum(1 for u in users if not u["is_active"]),
            }
        finally:
            conn.close()
        self.send_json({"ok": True, "data": {
            "users": users, "summary": summary, "current_user_id": auth_user(self)["id"],
        }})

    def admin_users_create(self):
        body = self.read_json()
        username = (body.get("username") or "").strip()
        password = body.get("password") or ""
        role = (body.get("role") or "user").strip()
        if not re.match(r"^[A-Za-z0-9_\-\u4e00-\u9fa5]{2,20}$", username):
            raise ApiError("用户名需为 2-20 位中文、字母、数字、下划线或短横线")
        if not 6 <= len(password) <= 128:
            raise ApiError("密码长度需为 6-128 位")
        if role not in ("admin", "user"):
            raise ApiError("角色只能是 admin 或 user")
        active = 1 if bool(body.get("is_active", True)) else 0
        salt, digest = hash_password(password)
        conn = connect()
        try:
            if conn.execute("SELECT id FROM users WHERE username=?", (username,)).fetchone():
                raise ApiError("用户名已存在", 409)
            cur = conn.execute(
                "INSERT INTO users(username,salt,password_hash,role,is_active,created_at) VALUES(?,?,?,?,?,?) RETURNING id",
                (username, salt, digest, role, active, now_iso()))
            user = {"id": cur.fetchone()["id"], "username": username, "role": role,
                    "is_active": bool(active), "created_at": now_iso()}
            conn.commit()
        finally:
            conn.close()
        self.send_json({"ok": True, "data": {"user": user}})

    def admin_users_update(self, raw_id):
        try:
            target_id = int(raw_id)
        except (TypeError, ValueError):
            raise ApiError("用户 ID 不正确")
        current = auth_user(self)
        body = self.read_json()
        conn = connect()
        try:
            row = conn.execute("SELECT * FROM users WHERE id=?", (target_id,)).fetchone()
            if not row:
                raise ApiError("用户不存在", 404)
            role = (body.get("role") or row["role"] or "user").strip()
            if role not in ("admin", "user"):
                raise ApiError("角色只能是 admin 或 user")
            active = 1 if bool(body.get("is_active", row["is_active"])) else 0
            password = body.get("password")
            new_salt = new_hash = None
            if password:
                if not 6 <= len(password) <= 128:
                    raise ApiError("密码长度需为 6-128 位")
                new_salt, new_hash = hash_password(password)
            if target_id == current["id"] and (role != "admin" or active != 1):
                raise ApiError("不能降级或停用当前登录的管理员账号")
            was_active_admin = row["role"] == "admin" and bool(row["is_active"])
            will_active_admin = role == "admin" and active == 1
            if was_active_admin and not will_active_admin:
                active_admins = conn.execute(
                    "SELECT COUNT(*) FROM users WHERE role='admin' AND is_active=1").fetchone()[0]
                if active_admins <= 1:
                    raise ApiError("至少需要保留一个启用状态的管理员")
            if new_hash:
                conn.execute("UPDATE users SET role=?, is_active=?, salt=?, password_hash=? WHERE id=?",
                             (role, active, new_salt, new_hash, target_id))
            else:
                conn.execute("UPDATE users SET role=?, is_active=? WHERE id=?",
                             (role, active, target_id))
            if not active or role != "admin" or new_hash:
                # 停用、降权或重置密码后，旧 Cookie 立即失效。
                conn.execute("DELETE FROM auth_tokens WHERE user_id=?", (target_id,))
            conn.commit()
            user = {"id": target_id, "username": row["username"], "role": role,
                    "is_active": bool(active), "created_at": row["created_at"]}
        finally:
            conn.close()
        self.send_json({"ok": True, "data": {"user": user}})

    def admin_users_delete(self, raw_id):
        try:
            target_id = int(raw_id)
        except (TypeError, ValueError):
            raise ApiError("用户 ID 不正确")
        current = auth_user(self)
        if target_id == current["id"]:
            raise ApiError("不能删除当前登录的账号")
        conn = connect()
        try:
            row = conn.execute("SELECT * FROM users WHERE id=?", (target_id,)).fetchone()
            if not row:
                raise ApiError("用户不存在", 404)
            if row["role"] == "admin" and bool(row["is_active"]):
                active_admins = conn.execute(
                    "SELECT COUNT(*) FROM users WHERE role='admin' AND is_active=1").fetchone()[0]
                if active_admins <= 1:
                    raise ApiError("至少需要保留一个启用状态的管理员")
            client = "u%d" % target_id
            conn.execute("DELETE FROM followup_answers WHERE owner_id=? OR session_id IN "
                         "(SELECT id FROM sessions WHERE client=?)", (target_id, client))
            conn.execute("DELETE FROM answers WHERE session_id IN (SELECT id FROM sessions WHERE client=?)", (client,))
            conn.execute("DELETE FROM session_items WHERE session_id IN (SELECT id FROM sessions WHERE client=?)", (client,))
            conn.execute("DELETE FROM sessions WHERE client=?", (client,))
            conn.execute("DELETE FROM wrongbook WHERE client=?", (client,))
            conn.execute("DELETE FROM wrongbook WHERE question_id IN "
                         "(SELECT id FROM questions WHERE owner_id=?)", (target_id,))
            conn.execute("DELETE FROM questions WHERE owner_id=?", (target_id,))
            conn.execute("DELETE FROM auth_tokens WHERE user_id=?", (target_id,))
            conn.execute("DELETE FROM ai_settings WHERE user_id=?", (target_id,))
            conn.execute("DELETE FROM users WHERE id=?", (target_id,))
            conn.commit()
            user = {"id": target_id, "username": row["username"]}
        finally:
            conn.close()
        self.send_json({"ok": True, "data": {"deleted": user}})
