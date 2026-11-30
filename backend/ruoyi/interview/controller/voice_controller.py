#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""若依式 Controller：voice_controller。服务端语音转写。"""
import base64

from backend.ruoyi.common.api import *  # noqa: F401,F403
from backend.ruoyi.common.asr import MAX_AUDIO_BYTES, MAX_BASE64_CHARS, transcribe_audio


class VoiceController:

    def transcribe_voice(self):
        self.require_user()
        body = self.read_json()
        encoded = body.get("audio") or body.get("audio_base64") or ""
        if not isinstance(encoded, str) or not encoded:
            raise ApiError("没有收到音频")
        if encoded.startswith("data:") and "," in encoded:
            encoded = encoded.split(",", 1)[1]
        if len(encoded) > MAX_BASE64_CHARS:
            raise ApiError("语音过长或文件过大，单段录音不能超过 8 MB", 413)
        try:
            audio = base64.b64decode(encoded, validate=False)
        except Exception:
            raise ApiError("音频内容不是有效的 Base64")
        if len(audio) > MAX_AUDIO_BYTES:
            raise ApiError("语音过长或文件过大，单段录音不能超过 8 MB", 413)
        mime = str(body.get("mime") or "audio/webm").lower()[:80]
        try:
            duration_ms = int(body.get("duration_ms") or 0)
        except (TypeError, ValueError):
            duration_ms = 0
        if duration_ms < 0 or duration_ms > 180000:
            raise ApiError("录音时长不正确")
        result = transcribe_audio(audio, mime, duration_ms)
        self.send_json({"ok": True, "data": result})
