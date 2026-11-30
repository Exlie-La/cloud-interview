#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""HTTP 入口、路由分发与应用启动（对应若依 framework 层）。"""
import argparse
import logging
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from backend.ruoyi.common.api import *  # noqa: F401,F403
from backend.ruoyi.common.asr import asr_status
from backend.ruoyi.interview.controller.ai_controller import AIController
from backend.ruoyi.interview.controller.cheat_controller import CheatController
from backend.ruoyi.interview.controller.meta_controller import MetaController
from backend.ruoyi.interview.controller.news_controller import NewsController
from backend.ruoyi.interview.controller.question_controller import QuestionController
from backend.ruoyi.interview.controller.resume_controller import ResumeController
from backend.ruoyi.interview.controller.session_controller import SessionController
from backend.ruoyi.interview.controller.voice_controller import VoiceController
from backend.ruoyi.interview.controller.wrong_controller import WrongController
from backend.ruoyi.interview.service.news_service import start_news_scheduler
from backend.ruoyi.system.controller.auth_controller import AuthController
from backend.ruoyi.system.controller.user_controller import UserController

LOGGER = logging.getLogger("cloud_interview")


class HandlerBase(BaseHTTPRequestHandler):
    def send_json(self, payload, status=200, headers=None):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        origin = cors_origin(self.headers.get("Origin"))
        if origin:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Access-Control-Allow-Credentials", "true")
            self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, X-Client-Id")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
        for key, val in (headers or []):
            self.send_header(key, val)
        self.end_headers()
        self.wfile.write(body)

    def read_json(self):
        length = int(self.headers.get("Content-Length") or 0)
        if not length:
            return {}
        raw = self.rfile.read(length)
        try:
            return json.loads(raw.decode("utf-8"))
        except Exception:
            raise ApiError("请求体不是合法 JSON")

    def require_user(self):
        user = auth_user(self)
        if not user:
            raise ApiError("请先登录后再使用该功能", 401)
        return user

    def require_admin(self):
        user = self.require_user()
        if (user.get("role") or "user") != "admin":
            raise ApiError("该功能仅管理员可用", 403)
        return user

    def issue_token(self, user_id):
        token = os.urandom(32).hex()
        conn = connect()
        try:
            conn.execute("DELETE FROM auth_tokens WHERE expires_ts<?", (time.time(),))
            conn.execute("INSERT INTO auth_tokens(token,user_id,created_at,expires_ts) VALUES(?,?,?,?)",
                         (token, user_id, now_iso(), time.time() + 30 * 86400))
            conn.commit()
        finally:
            conn.close()
        return token

    def cookie_header(self, token="", max_age=30 * 86400):
        parts = ["ci_token=%s" % token, "Path=/", "HttpOnly", "SameSite=%s" % COOKIE_SAMESITE, "Max-Age=%d" % max_age]
        if COOKIE_SECURE:
            parts.append("Secure")
        return "; ".join(parts)

    def send_unexpected_error(self, exc):
        """只把通用错误返回给客户端，完整堆栈留在服务端日志。"""
        LOGGER.error(
            "未处理异常 %s %s: %s",
            getattr(self, "command", "?"),
            getattr(self, "path", "?"),
            exc,
            exc_info=True,
        )
        self.send_json({"ok": False, "error": {"message": "服务端异常，请稍后重试"}}, 500)

    def do_OPTIONS(self):
        self.send_response(204)
        origin = cors_origin(self.headers.get("Origin"))
        if origin:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Access-Control-Allow-Credentials", "true")
            self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, X-Client-Id")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
        self.send_header("Access-Control-Max-Age", "600")
        self.end_headers()

    def do_GET(self):
        try:
            self.route_get()
        except ApiError as e:
            self.send_json({"ok": False, "error": {"message": e.message}}, e.status)
        except Exception as e:  # noqa: BLE001
            self.send_unexpected_error(e)

    def do_POST(self):
        try:
            self.route_write("POST")
        except ApiError as e:
            self.send_json({"ok": False, "error": {"message": e.message}}, e.status)
        except Exception as e:  # noqa: BLE001
            self.send_unexpected_error(e)

    def do_PUT(self):
        try:
            self.route_write("PUT")
        except ApiError as e:
            self.send_json({"ok": False, "error": {"message": e.message}}, e.status)
        except Exception as e:  # noqa: BLE001
            self.send_unexpected_error(e)

    def do_DELETE(self):
        try:
            self.route_write("DELETE")
        except ApiError as e:
            self.send_json({"ok": False, "error": {"message": e.message}}, e.status)
        except Exception as e:  # noqa: BLE001
            self.send_unexpected_error(e)

    def route_get(self):
        parsed = urlparse(self.path)
        path = parsed.path
        query = parse_qs(parsed.query)
        if not path.startswith("/api/"):
            raise ApiError("后端仅提供 /api 接口，前端请独立部署", 404)
        if path == "/api/health":
            return self.send_json({"ok": True, "service": "cloud-interview",
                               "database": "postgres" if using_postgres() else "sqlite",
                               "asr": "configured" if asr_status().get("configured") else "unconfigured",
                               "time": now_iso()})
        if path == "/api/auth/me":
            return self.get_me()
        if path == "/api/user/profile":
            self.require_user()
            return self.get_user_profile()
        if path == "/api/meta":
            return self.get_meta()
        if path == "/api/news":
            return self.get_news(query)
        if path == "/api/stats":
            self.require_user()
            return self.get_stats(client_of(self, query))
        if path == "/api/sessions":
            self.require_user()
            return self.list_sessions(client_of(self, query))
        if path.startswith("/api/sessions/") and path.endswith("/report"):
            sid = path.split("/")[3]
            return self.get_report(sid, client_of(self, query))
        if path.startswith("/api/sessions/"):
            return self.get_session(path.split("/")[3], client_of(self, query))
        if path.startswith("/api/cheat/"):
            self.require_user()
            return self.get_cheat_detail(unquote(path.split("/")[3]), client_of(self, query))
        if path == "/api/wrong/analysis":
            self.require_user()
            return self.get_wrong_analysis(client_of(self, query))
        if path == "/api/wrong":
            self.require_user()
            return self.get_wrong(client_of(self, query), query)
        if path == "/api/ai/config":
            self.require_user()
            return self.get_ai_config()
        if path.startswith("/api/questions/") and path.endswith("/thread"):
            self.require_user()
            return self.question_thread(path.split("/")[3], query)
        if path == "/api/admin/users":
            self.require_admin()
            return self.admin_users_list()
        if path == "/api/admin/users/":
            raise ApiError("接口不存在", 404)
        if path == "/api/admin/questions":
            self.require_user()
            return self.admin_list(query)
        if path == "/api/admin/banks":
            self.require_user()
            return self.bank_list()
        if path == "/api/admin/export":
            self.require_user()
            return self.admin_export(query)
        raise ApiError("接口不存在", 404)

    def route_write(self, method):
        parsed = urlparse(self.path)
        path = parsed.path
        query = parse_qs(parsed.query)
        if method == "POST" and path == "/api/auth/register":
            return self.register_user()
        if method == "POST" and path == "/api/news/refresh":
            return self.news_refresh()
        if method == "POST" and path == "/api/auth/login":
            return self.login_user()
        if method == "POST" and path == "/api/auth/logout":
            return self.logout_user()
        if method == "PUT" and path == "/api/user/profile":
            self.require_user()
            return self.save_user_profile()
        if method == "POST" and path == "/api/user/password":
            self.require_user()
            return self.change_user_password()
        if method == "POST" and path == "/api/resume/parse":
            self.require_user()
            return self.parse_resume()
        if method == "POST" and path == "/api/resume/analyze":
            self.require_user()
            return self.analyze_resume()
        if method == "POST" and path == "/api/sessions":
            return self.create_session(client_of(self, query))
        if method == "DELETE" and path == "/api/history":
            self.require_user()
            return self.clear_history(client_of(self, query))
        if method == "DELETE" and path == "/api/wrong":
            self.require_user()
            return self.clear_wrong(client_of(self, query))
        if method == "POST" and path.endswith("/answers") and path.startswith("/api/sessions/"):
            sid = path.split("/")[3]
            return self.submit_answer(sid, client_of(self, query))
        if method == "POST" and path.endswith("/finish") and path.startswith("/api/sessions/"):
            sid = path.split("/")[3]
            return self.finish_session(sid, client_of(self, query))
        if method == "POST" and path.endswith("/rescore") and path.startswith("/api/sessions/"):
            sid = path.split("/")[3]
            self.require_user()
            return self.rescore_session(sid, client_of(self, query))
        if method == "POST" and path == "/api/ai/config":
            self.require_user()
            return self.save_ai_config()
        if method == "POST" and path == "/api/ai/test":
            self.require_user()
            return self.test_ai_config()
        if method == "POST" and path == "/api/ai/generate":
            self.require_user()
            return self.generate_ai_questions()
        if method == "POST" and path == "/api/ai/followup":
            self.require_user()
            return self.ai_followup()
        if method == "POST" and path == "/api/ai/followup/answer":
            self.require_user()
            return self.save_followup_answer()
        if method == "POST" and path == "/api/voice/transcribe":
            self.require_user()
            return self.transcribe_voice()
        if method == "POST" and path == "/api/admin/users":
            self.require_admin()
            return self.admin_users_create()
        if method == "PUT" and path.startswith("/api/admin/users/"):
            self.require_admin()
            return self.admin_users_update(path.split("/")[-1])
        if method == "DELETE" and path.startswith("/api/admin/users/"):
            self.require_admin()
            return self.admin_users_delete(path.split("/")[-1])
        if method == "POST" and path == "/api/admin/questions":
            self.require_user()
            return self.admin_create()
        if method == "POST" and path == "/api/admin/banks":
            self.require_user()
            return self.bank_create()
        if method == "DELETE" and path.startswith("/api/admin/banks/"):
            self.require_user()
            return self.bank_delete(path.split("/")[-1])
        if method == "PUT" and path.startswith("/api/admin/questions/"):
            self.require_user()
            return self.admin_update(path.split("/")[-1])
        if method == "DELETE" and path == "/api/ai/config":
            self.require_user()
            return self.delete_ai_config()
        if method == "DELETE" and path.startswith("/api/admin/questions/"):
            self.require_user()
            return self.admin_delete(path.split("/")[-1])
        if method == "POST" and path == "/api/admin/import":
            self.require_user()
            return self.admin_import()
        if method == "DELETE" and path.startswith("/api/wrong/"):
            self.require_user()
            return self.remove_wrong(client_of(self, query), path.split("/")[-1])
        raise ApiError("接口不存在", 404)

    def log_message(self, fmt, *args):  # noqa: A003
        if os.environ.get("CLOUD_INTERVIEW_QUIET") == "1":
            return
        sys.stdout.write("[%s] %s\n" % (now_iso(), fmt % args))

class Handler(
    AuthController,
    UserController,
    MetaController,
    NewsController,
    SessionController,
    CheatController,
    WrongController,
    ResumeController,
    AIController,
    VoiceController,
    QuestionController,
    HandlerBase,
):
    """按若依分层组合控制器；HTTP 生命周期与路由留在 framework 层。"""


def main():
    parser = argparse.ArgumentParser(description="云计算运维模拟面试 - 本地服务")
    parser.add_argument("--port", type=int, default=int(os.environ.get("PORT", "8787")))
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--reset", action="store_true", help="删除数据库并从 seed 重新导入")
    args = parser.parse_args()

    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass
    logging.basicConfig(
        stream=sys.stderr,
        level=logging.INFO,
        format="[%(asctime)s] %(levelname)s %(name)s: %(message)s",
    )

    init_db(reset=args.reset)
    start_news_scheduler(1800)
    ThreadingHTTPServer.request_queue_size = 128
    ThreadingHTTPServer.daemon_threads = True
    httpd = ThreadingHTTPServer((args.host, args.port), Handler)
    print("=" * 52)
    print(" 云运维面试舱 已启动")
    print(" 地址： http://%s:%d" % (args.host, args.port))
    if using_postgres():
        print(" 数据库： PostgreSQL")
    else:
        print(" 题库： %s" % DB_PATH)
    print(" 停止： Ctrl+C")
    print("=" * 52)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\n已停止")


if __name__ == "__main__":
    main()
