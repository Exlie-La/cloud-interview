#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""若依式 Controller：cheat_controller。"""
from backend.ruoyi.common.api import *  # noqa: F401,F403


class CheatController:


    def get_cheat_detail(self, module_id, client):
        conn = connect()
        try:
            row = conn.execute("SELECT * FROM modules WHERE id=?", (module_id,)).fetchone()
            if not row:
                raise ApiError("模块不存在", 404)
            mods = load_modules(conn)
            target = next((m for m in mods if m["id"] == module_id), None)
            if not target:
                raise ApiError("模块不存在", 404)
            vis = visible_question_sql("q", owner_of_client(client))
            base = " FROM questions q WHERE q.module=? AND COALESCE(q.parent_id,'')='' AND " + vis
            total = conn.execute("SELECT COUNT(*)" + base, (module_id,)).fetchone()[0]
            levels = {str(r["level"]): r["n"] for r in conn.execute(
                "SELECT q.level, COUNT(*) n" + base + " GROUP BY q.level", (module_id,))}
            # 速查详情展示本模块的公共题与当前账号私有题；追问是原题附属子题，不单独进入速查卡。
            questions = [row_to_question(q) for q in conn.execute(
                "SELECT q.*" + base +
                " ORDER BY CASE q.type WHEN 's' THEN 0 WHEN 'm' THEN 1 ELSE 2 END, q.level, q.id",
                (module_id,)).fetchall()]
            type_counts = {t: 0 for t in ("s", "m", "k")}
            for q in questions:
                type_counts[q["type"]] = type_counts.get(q["type"], 0) + 1
            wrong = conn.execute(
                "SELECT q.* FROM wrongbook w JOIN questions q ON w.question_id=q.id "
                "WHERE w.client=? AND q.module=? AND COALESCE(q.parent_id,'')='' AND " + vis +
                " ORDER BY w.created_at DESC LIMIT 3",
                (client, module_id)).fetchall()
            wrong_total = conn.execute(
                "SELECT COUNT(*) FROM wrongbook w JOIN questions q ON w.question_id=q.id "
                "WHERE w.client=? AND q.module=? AND COALESCE(q.parent_id,'')='' AND " + vis,
                (client, module_id)).fetchone()[0]
            mistakes = [row_to_question(q) for q in wrong]
            stats = conn.execute(
                "SELECT COUNT(*) n, SUM(a.correct) c, SUM(a.score) sc FROM answers a "
                "JOIN sessions s ON a.session_id=s.id JOIN questions q ON a.question_id=q.id "
                "WHERE s.client=? AND q.module=? AND " + vis,
                (client, module_id)).fetchone()
            answered = stats["n"] or 0
            accuracy = round(float(stats["sc"] or 0) / answered * 100) if answered else 0
            idx = next(i for i, m in enumerate(mods) if m["id"] == module_id)
            related = {
                "prev": mods[idx - 1] if idx > 0 else None,
                "next": mods[idx + 1] if idx + 1 < len(mods) else None,
            }
            self.send_json({"ok": True, "data": {
                "module": {"id": target["id"], "name": target["name"], "en": target["en"],
                           "description": target["description"], "notes": target["notes"],
                           "count": total, "levels": levels},
                "questions": questions, "mistakes": mistakes, "related": related,
                "wrong_count": wrong_total,
                "stats": {"answered": answered, "correct": stats["c"] or 0, "accuracy": accuracy},
            }})
        finally:
            conn.close()
