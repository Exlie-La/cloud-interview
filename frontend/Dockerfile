# syntax=docker/dockerfile:1
# 前端静态站镜像：Nginx 托管，/api 反代到 backend:8787
FROM nginx:1.27-alpine

COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY frontend/index.html /usr/share/nginx/html/index.html
COPY frontend/styles.css /usr/share/nginx/html/styles.css
COPY frontend/config.js /usr/share/nginx/html/config.js
COPY frontend/app.js /usr/share/nginx/html/app.js

EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1/healthz || exit 1
