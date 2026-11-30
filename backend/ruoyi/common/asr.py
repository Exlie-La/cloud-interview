#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""服务端语音转写：对接 OpenAI 兼容的 audio/transcriptions 接口。

音频只在内存中转发给 ASR 服务，不落盘、不写入数据库。
"""
import json
import os
import re
import ssl
import uuid
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from backend.ruoyi.common.ai import normalize_ai_base
from backend.ruoyi.common.exception import ApiError

MAX_AUDIO_BYTES = 8 * 1024 * 1024
MAX_BASE64_CHARS = 12 * 1024 * 1024
DEFAULT_MODEL = "whisper-1"
ALLOWED_MIME = {
    "audio/webm": "webm",
    "audio/ogg": "ogg",
    "audio/mp4": "mp4",
    "audio/mpeg": "mp3",
    "audio/wav": "wav",
    "audio/x-wav": "wav",
    "audio/flac": "flac",
}


def _env(name, default=""):
    return str(os.environ.get(name) or default).strip()


def asr_config():
    base = _env("ASR_BASE_URL")
    model = _env("ASR_MODEL", DEFAULT_MODEL)
    api_key = _env("ASR_API_KEY")
    language = _env("ASR_LANGUAGE", "zh")
    prompt = _env("ASR_PROMPT")
    mock_text = _env("ASR_MOCK_TEXT")
    mock_enabled = _env("ASR_MOCK_ENABLED") == "1"
    if mock_enabled and mock_text:
        return {
            "configured": True, "mode": "mock", "base_url": "", "model": model,
            "api_key": "", "language": language, "prompt": prompt, "mock_text": mock_text,
        }
    if not base or not model:
        return {"configured": False, "mode": "unconfigured"}
    try:
        base = normalize_ai_base(base)
    except ApiError:
        return {"configured": False, "mode": "unconfigured"}
    return {
        "configured": True, "mode": "openai-compatible", "base_url": base, "model": model,
        "api_key": api_key, "language": language, "prompt": prompt, "mock_text": "",
    }


def asr_status():
    cfg = asr_config()
    return {"configured": bool(cfg.get("configured")), "mode": cfg.get("mode", "unconfigured")}


def asr_endpoint(base_url):
    base = normalize_ai_base(base_url)
    if base.endswith("/audio/transcriptions"):
        return base
    return base + "/audio/transcriptions"


def _short_error(text):
    text = re.sub(r"\s+", " ", str(text or "")).strip()
    return text[:240] or "无错误详情"


def _audio_ext(mime):
    mime = (mime or "").split(";", 1)[0].strip().lower()
    return ALLOWED_MIME.get(mime, ""), mime


def _multipart(cfg, audio, mime):
    boundary = "----ci-asr-" + uuid.uuid4().hex
    ext, clean_mime = _audio_ext(mime)
    if not ext:
        raise ApiError("不支持的音频格式：%s" % (clean_mime or "unknown"), 415)
    parts = []

    def field(name, value):
        if value:
            parts.append(("--%s\r\nContent-Disposition: form-data; name=\"%s\"\r\n\r\n%s\r\n" %
                          (boundary, name, value)).encode("utf-8"))

    field("model", cfg["model"])
    if cfg.get("language"):
        field("language", cfg["language"])
    field("response_format", "json")
    if cfg.get("prompt"):
        field("prompt", cfg["prompt"])
    parts.append((
        "--%s\r\nContent-Disposition: form-data; name=\"file\"; filename=\"answer.%s\"\r\n"
        "Content-Type: %s\r\n\r\n" % (boundary, ext, clean_mime)
    ).encode("utf-8"))
    parts.append(audio)
    parts.append(("\r\n--%s--\r\n" % boundary).encode("utf-8"))
    return b"".join(parts), "multipart/form-data; boundary=%s" % boundary


def _extract_text(data):
    if isinstance(data, str):
        return data.strip()
    if not isinstance(data, dict):
        return ""
    for key in ("text", "transcript", "result"):
        value = data.get(key)
        if isinstance(value, str) and value.strip():
            return value.strip()
        if isinstance(value, dict):
            nested = _extract_text(value)
            if nested:
                return nested
    for key in ("data", "output", "results"):
        nested = _extract_text(data.get(key))
        if nested:
            return nested
    return ""


def transcribe_audio(audio, mime, duration_ms=0):
    if not audio:
        raise ApiError("没有收到音频")
    if len(audio) > MAX_AUDIO_BYTES:
        raise ApiError("语音过长或文件过大，单段录音不能超过 8 MB", 413)
    cfg = asr_config()
    if not cfg.get("configured"):
        raise ApiError("语音转写服务未配置，请在服务端设置 ASR_BASE_URL 与 ASR_MODEL", 503)
    if cfg.get("mode") == "mock":
        return {"text": cfg["mock_text"], "provider": "mock", "duration_ms": int(duration_ms or 0)}

    body, content_type = _multipart(cfg, audio, mime)
    endpoint = asr_endpoint(cfg["base_url"])
    headers = {
        "Content-Type": content_type,
        "Accept": "application/json",
        "User-Agent": "Mozilla/5.0 (compatible; cloud-interview/1.0)",
    }
    if cfg.get("api_key"):
        headers["Authorization"] = "Bearer " + cfg["api_key"]
    req = Request(endpoint, data=body, headers=headers, method="POST")
    try:
        with urlopen(req, timeout=120) as resp:
            raw = resp.read(1_500_000).decode("utf-8", "replace")
    except HTTPError as e:
        try:
            detail = e.read(1200).decode("utf-8", "replace")
        except Exception:
            detail = ""
        if e.code == 401:
            raise ApiError("语音转写鉴权失败，请检查 ASR_API_KEY", 503)
        if e.code == 413:
            raise ApiError("语音文件超过 ASR 服务的大小限制", 413)
        if e.code == 429:
            raise ApiError("语音转写服务限流，请稍后重试", 429)
        status = 502 if e.code >= 500 else 400
        raise ApiError("语音转写服务返回 HTTP %s：%s" % (e.code, _short_error(detail)), status)
    except URLError as e:
        reason = getattr(e, "reason", e)
        raise ApiError("无法连接语音转写服务：%s" % _short_error(reason), 502)
    except TimeoutError:
        raise ApiError("语音转写服务响应超时，请稍后重试", 504)
    except (ssl.SSLError, ConnectionError, OSError) as e:
        raise ApiError("语音转写连接中断：%s" % _short_error(e), 502)

    try:
        data = json.loads(raw)
        text = _extract_text(data)
    except Exception:
        text = raw.strip()
    if not text:
        raise ApiError("语音转写没有返回文字，请重新录制或检查 ASR 服务")
    return {"text": text[:4000], "provider": "openai-compatible", "duration_ms": int(duration_ms or 0)}
