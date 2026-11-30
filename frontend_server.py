#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""前端静态文件服务（桌面客户端内置使用）。

比 `python -m http.server` 多两点：
- listen backlog 提到 128，避免页面一次加载十几个资源时排队/被拒
- HTTP/1.1 keep-alive，同一连接复用，减少本机连接开销
"""
import os
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer


class FrontendServer(ThreadingHTTPServer):
    request_queue_size = 128
    daemon_threads = True
    allow_reuse_address = True


class FrontendHandler(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *args):
        sys.stderr.write("%s - - [%s] %s\n" % (
            self.address_string(), self.log_date_time_string(), fmt % args))
        sys.stderr.flush()


def main():
    if len(sys.argv) > 1:
        port = int(sys.argv[1])
    else:
        port = 5173
    directory = sys.argv[2] if len(sys.argv) > 2 else os.path.join(
        os.path.dirname(os.path.abspath(__file__)), "frontend")
    handler = partial(FrontendHandler, directory=directory)
    httpd = FrontendServer(("127.0.0.1", port), handler)
    print("Serving %s on 127.0.0.1:%d (keep-alive, backlog=128)" % (directory, port), flush=True)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        httpd.server_close()


if __name__ == "__main__":
    main()
