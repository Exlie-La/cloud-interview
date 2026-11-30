# syntax=docker/dockerfile:1
# 后端 API 镜像：只提供 /api，不含前端静态文件
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    TZ=Asia/Shanghai \
    PORT=8787

RUN apt-get update \
 && apt-get install -y --no-install-recommends tzdata \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# 构建上下文为项目根目录
COPY backend/server.py ./server.py
COPY backend/db.py ./db.py
COPY backend/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

COPY seed ./seed

RUN useradd --create-home --uid 10001 appuser \
 && mkdir -p /app/data \
 && chown -R appuser:appuser /app

USER appuser
VOLUME ["/app/data"]
EXPOSE 8787

HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD python -c "import os,urllib.request;urllib.request.urlopen('http://127.0.0.1:'+os.environ.get('PORT','8787')+'/api/health',timeout=2).read()" || exit 1

CMD ["sh", "-c", "exec python server.py --host 0.0.0.0 --port \"${PORT}\""]
