#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""OpenAI 兼容接口调用、JSON 解析与 AI 题目辅助。"""
import json
import re
import ssl
from urllib.error import HTTPError, URLError
from urllib.parse import urlparse
from urllib.request import Request, urlopen

from backend.ruoyi.common.exception import ApiError
def mask_secret(value):
    value = (value or "").strip()
    if not value:
        return ""
    if len(value) <= 8:
        return "•" * min(len(value), 8)
    return value[:4] + "…" + value[-4:]


def normalize_ai_base(value):
    base = (value or "").strip().rstrip("/")
    if base and not re.match(r"^https?://", base, re.I):
        base = "https://" + base
    if not base:
        raise ApiError("请填写 API 地址")
    if len(base) > 500:
        raise ApiError("API 地址过长")
    parsed = urlparse(base)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        raise ApiError("API 地址需为完整的 http(s) 地址，例如 https://api.openai.com/v1")
    if parsed.username or parsed.password:
        raise ApiError("API 地址不能包含用户名或密码")
    if parsed.query or parsed.fragment:
        raise ApiError("API 地址不能带查询参数或锚点")
    try:
        parsed.port
    except ValueError:
        raise ApiError("API 地址的端口不正确")
    return "%s://%s%s" % (parsed.scheme, parsed.netloc, parsed.path.rstrip("/"))


def ai_endpoint(base_url):
    base = normalize_ai_base(base_url)
    # Pollinations 等免费服务直接暴露 /openai 作为完整对话端点
    if base.endswith("/chat/completions") or base.endswith("/openai"):
        return base
    return base + "/chat/completions"


def is_free_pollinations(base_url):
    try:
        return urlparse(normalize_ai_base(base_url)).netloc.lower().split(":")[0] == "text.pollinations.ai"
    except Exception:
        return False


def free_limit_wait(text, default=46):
    match = re.search(r"retry after\s*(\d+)\s*s", str(text or ""), re.I)
    return min(95, max(5, int(match.group(1)) + 3)) if match else default


def _short_ai_error(text):
    text = re.sub(r"\s+", " ", str(text or "")).strip()
    return text[:300] or "无错误详情"


def call_ai_chat(base_url, api_key, model, messages, max_tokens=600, temperature=0.2, timeout=70):
    endpoint = ai_endpoint(base_url)
    payload = json.dumps({
        "model": model,
        "messages": messages,
        "temperature": temperature,
        "max_tokens": max_tokens,
        "stream": False,
    }, ensure_ascii=False).encode("utf-8")
    headers = {"Content-Type": "application/json", "Accept": "application/json",
               "User-Agent": "Mozilla/5.0 (compatible; cloud-interview/1.0)"}
    if api_key:
        headers["Authorization"] = "Bearer " + api_key
    req = Request(endpoint, data=payload, headers=headers, method="POST")
    try:
        with urlopen(req, timeout=timeout) as resp:
            raw = resp.read(2_000_000).decode("utf-8", "replace")
    except HTTPError as e:
        try:
            detail = e.read(1200).decode("utf-8", "replace")
        except Exception:
            detail = ""
        # 上游 5xx 视作网关错误，便于前端区分“服务端自身故障”和“AI 服务不可用”。
        status = 502 if e.code >= 500 else 400
        raise ApiError("AI 接口返回 HTTP %s：%s" % (e.code, _short_ai_error(detail)), status)
    except URLError as e:
        reason = getattr(e, "reason", e)
        text = str(reason)
        if "getaddrinfo" in text or "Name or service not known" in text or "No address associated" in text:
            raise ApiError("无法解析 API 地址的域名，请检查地址是否正确（短链接不能直接当 API 地址）", 502)
        raise ApiError("无法连接 AI 接口：%s" % _short_ai_error(reason), 502)
    except TimeoutError:
        raise ApiError("AI 接口响应超时，请检查地址或稍后重试", 504)
    except (ssl.SSLError, ConnectionError, OSError) as e:
        # RemoteDisconnected、连接重置、TLS 握手失败等网络层异常，不能让它们落到通用 500。
        raise ApiError("AI 接口连接中断，请稍后重试：%s" % _short_ai_error(e), 502)
    try:
        data = json.loads(raw)
    except Exception:
        raise ApiError("AI 接口返回的不是 JSON：%s" % _short_ai_error(raw))
    if isinstance(data, dict) and data.get("error"):
        err = data["error"]
        if isinstance(err, dict):
            err = err.get("message") or err
        raise ApiError("AI 接口报错：%s" % _short_ai_error(err))
    try:
        content = data["choices"][0]["message"]["content"]
    except (KeyError, IndexError, TypeError):
        raise ApiError("AI 返回结构不符合 OpenAI 格式（缺少 choices[0].message.content）")
    if isinstance(content, list):
        content = "".join(str(x.get("text", "")) if isinstance(x, dict) else str(x) for x in content)
    content = (content or "").strip()
    if not content:
        raise ApiError("AI 返回了空内容")
    return content


def extract_complete_json_objects(text):
    """从被截断的 JSON 数组里抢救已经闭合的题目对象。"""
    out = []
    i = 0
    n = len(text or "")
    while i < n:
        if text[i] != "{":
            i += 1
            continue
        start = i
        depth = 0
        in_string = False
        escaped = False
        closed = False
        while i < n:
            ch = text[i]
            if in_string:
                if escaped:
                    escaped = False
                elif ch == "\\":
                    escaped = True
                elif ch == '"':
                    in_string = False
            else:
                if ch == '"':
                    in_string = True
                elif ch == "{":
                    depth += 1
                elif ch == "}":
                    depth -= 1
                    if depth == 0:
                        closed = True
                        i += 1
                        break
            i += 1
        if not closed:
            break
        snippet = text[start:i]
        try:
            obj = json.loads(snippet)
        except Exception:
            continue
        if isinstance(obj, dict):
            out.append(obj)
    return out


def parse_ai_payload(text):
    cleaned = (text or "").strip()
    cleaned = re.sub(r"^```[a-zA-Z0-9_-]*\s*", "", cleaned)
    cleaned = re.sub(r"\s*```$", "", cleaned).strip()
    candidates = [cleaned]
    left, right = cleaned.find("["), cleaned.rfind("]")
    if left >= 0 and right > left:
        candidates.append(cleaned[left:right + 1])
    left, right = cleaned.find("{"), cleaned.rfind("}")
    if left >= 0 and right > left:
        candidates.append(cleaned[left:right + 1])
    for candidate in candidates:
        try:
            obj = json.loads(candidate)
        except Exception:
            continue
        if isinstance(obj, list):
            return obj
        if isinstance(obj, dict):
            for key in ("questions", "items", "data"):
                if isinstance(obj.get(key), list):
                    return obj[key]
    salvaged = extract_complete_json_objects(cleaned)
    if salvaged:
        return salvaged
    raise ApiError("AI 没有返回可解析的 JSON 题目数组，请换模型或重试")


def normalize_ai_answer(value):
    if not isinstance(value, list):
        value = [value]
    out = []
    for item in value:
        if isinstance(item, bool):
            continue
        if isinstance(item, int):
            out.append(item)
            continue
        text = str(item).strip()
        if not text:
            continue
        if re.fullmatch(r"[A-Za-z]", text):
            out.append(ord(text.upper()) - 65)
        elif re.fullmatch(r"[A-Za-z][\.\、\):：]?", text):
            out.append(ord(text[0].upper()) - 65)
        elif re.fullmatch(r"\d+", text):
            out.append(int(text))
        elif text.startswith(("选项", "答案")):
            continue
    return sorted(set(out))

