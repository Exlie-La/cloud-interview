#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""题库读取 Mapper。"""
import json

from backend.ruoyi.interview.domain.scoring import parse_answer
def load_modules(conn):
    rows = conn.execute("SELECT * FROM modules ORDER BY id").fetchall()
    counts = {r["module"]: r["n"] for r in conn.execute(
        "SELECT module, COUNT(*) n FROM questions "
        "WHERE owner_id=0 AND COALESCE(parent_id,'')='' GROUP BY module")}
    out = []
    for r in rows:
        out.append({
            "id": r["id"], "name": r["name"], "en": r["en"] or "",
            "description": r["description"] or "",
            "notes": json.loads(r["notes"] or "[]"),
            "count": counts.get(r["id"], 0),
        })
    return out


def row_to_question(row, include_answer=True):
    q = {
        "id": row["id"], "module": row["module"], "level": int(row["level"]),
        "type": row["type"], "question": row["question"],
        "options": json.loads(row["options"] or "[]"),
        "owner_id": int(row["owner_id"] or 0) if "owner_id" in row.keys() else 0,
        "source": (row["source"] if "source" in row.keys() else "official") or "official",
        "parent_id": (row["parent_id"] if "parent_id" in row.keys() else "") or "",
        "origin_session": (row["origin_session"] if "origin_session" in row.keys() else "") or "",
        "bank_id": (row["bank_id"] if "bank_id" in row.keys() else "") or "",
    }
    if include_answer:
        q["answer"] = parse_answer(json.loads(row["answer"] or "[]"))
        kp = json.loads(row["keypoints"] or "[]")
        q["keypoints"] = kp if isinstance(kp, list) else []
        q["explain"] = row["explain"] or ""
        q["reference_answer"] = (row["reference_answer"] if "reference_answer" in row.keys() else "") or ""
    return q

