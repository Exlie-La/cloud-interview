#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""判分与知识点提取（domain 层）。"""
import json
import re
def parse_answer(raw):
    """把答案/选项下标归一化为整数列表；非法值直接忽略，避免外部输入触发 500。"""
    def as_index(value):
        try:
            if isinstance(value, bool):
                return None
            return int(value)
        except (TypeError, ValueError):
            return None

    if isinstance(raw, list):
        return [index for index in (as_index(x) for x in raw) if index is not None]
    if isinstance(raw, (int, float)):
        index = as_index(raw)
        return [] if index is None else [index]
    if isinstance(raw, str) and raw.strip().lstrip("-").isdigit():
        return [int(raw.strip())]
    return []


def score_answer(qtype, answer, picked, self_assessment):
    """返回 (correct, score)"""
    answer = parse_answer(answer)
    if qtype == "s":
        ok = len(picked) == 1 and answer and picked[0] == answer[0]
        return (1 if ok else 0, 1.0 if ok else 0.0)
    if qtype == "m":
        ok = bool(answer) and sorted(set(picked)) == sorted(set(answer))
        return (1 if ok else 0, 1.0 if ok else 0.0)
    # 简答：按自评折算
    s = (self_assessment or "").strip()
    if s == "full":
        return (1, 1.0)
    if s == "part":
        return (0, 0.6)
    return (0, 0.0)


def knowledge_point(q):
    text = (q.get("question") or "").strip()
    match = re.search(r"「([^」]{2,32})」", text)
    if match:
        return match.group(1).strip()
    explain = (q.get("explain") or "").strip()
    if explain:
        head = re.split(r"[：:]", explain, 1)[0].strip()
        if 2 <= len(head) <= 30:
            return head
        return explain[:30].rstrip("，。；") + "…"
    keypoints = q.get("keypoints") or []
    if keypoints:
        return str(keypoints[0])[:30].rstrip("，。；") + "…"
    return text.replace("【", "").replace("】", "")[:26] + "…"


def normalize_ai_score(value):
    """把模型给出的 0-1 / 0-100 分值统一为 0-1；兼容 "0.7 分" 这类文本。"""
    try:
        num = float(value)
    except (TypeError, ValueError):
        match = re.search(r"-?\d+(?:\.\d+)?", str(value or ""))
        if not match:
            return None
        try:
            num = float(match.group(0))
        except ValueError:
            return None
    if num > 1 and num <= 100:
        num = num / 100.0
    return max(0.0, min(1.0, round(num, 2)))


def _assessment_json(text):
    cleaned = str(text or "").strip()
    cleaned = re.sub(r"^```[a-zA-Z0-9_-]*\s*", "", cleaned)
    cleaned = re.sub(r"\s*```$", "", cleaned).strip()
    candidates = [cleaned]
    left, right = cleaned.find("{"), cleaned.rfind("}")
    if left >= 0 and right > left:
        candidates.append(cleaned[left:right + 1])
    left, right = cleaned.find("["), cleaned.rfind("]")
    if left >= 0 and right > left:
        candidates.append(cleaned[left:right + 1])
    for candidate in candidates:
        try:
            data = json.loads(candidate)
        except Exception:
            continue
        if isinstance(data, list):
            return {"items": data}
        if isinstance(data, dict):
            for key in ("items", "results", "data", "questions"):
                if isinstance(data.get(key), list):
                    return {"overall": str(data.get("overall") or data.get("summary") or "").strip(),
                            "items": data[key]}
            return data
    return None


def parse_ai_assessment(text):
    """解析 AI 评分 JSON；缺字段的单题直接跳过，避免把脏数据写进成绩。"""
    data = _assessment_json(text)
    if not data:
        return None
    out = {"overall": str(data.get("overall") or data.get("summary") or "").strip()[:600], "items": []}
    for raw in data.get("items") or []:
        if not isinstance(raw, dict):
            continue
        score = normalize_ai_score(raw.get("score", raw.get("ai_score")))
        if score is None:
            continue
        followups = []
        raw_fu = raw.get("followups") or raw.get("follow_ups") or []
        if isinstance(raw_fu, dict):
            raw_fu = [raw_fu]
        for fu in raw_fu if isinstance(raw_fu, list) else []:
            if not isinstance(fu, dict):
                continue
            fscore = normalize_ai_score(fu.get("score", fu.get("ai_score")))
            if fscore is None:
                continue
            followups.append({
                "id": str(fu.get("id") or fu.get("question_id") or "").strip(),
                "score": fscore,
                "comment": str(fu.get("comment") or fu.get("reason") or "").strip()[:300],
            })
        out["items"].append({
            "id": str(raw.get("id") or raw.get("question_id") or "").strip(),
            "score": score,
            "comment": str(raw.get("comment") or raw.get("reason") or "").strip()[:300],
            "followups": followups,
        })
    return out if out["items"] or out["overall"] else None



