#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""若依式 Controller：wrong_controller。"""
from backend.ruoyi.common.api import *  # noqa: F401,F403


class WrongController:


    def get_wrong(self, client, query=None):
        query = query or {}
        module = (query.get("module", [""])[0] or "all").strip()
        qtype = (query.get("type", [""])[0] or "all").strip()
        paged = bool(query.get("page") or query.get("page_size"))
        try:
            page = max(1, int((query.get("page", ["1"])[0] or 1)))
        except (TypeError, ValueError):
            page = 1
        try:
            page_size = min(20, max(10, int((query.get("page_size", ["10"])[0] or 10))))
        except (TypeError, ValueError):
            page_size = 10
        conn = connect()
        try:
            vis = visible_question_sql("q", owner_of_client(client))
            base = ("SELECT q.*, w.created_at, w.last_picked, w.last_text, w.last_correct, "
                    "w.last_at, w.wrong_count FROM wrongbook w "
                    "JOIN questions q ON w.question_id=q.id WHERE w.client=? AND " + vis)
            all_rows = conn.execute(base + " ORDER BY w.created_at DESC", (client,)).fetchall()
            mods = {m["id"]: m["name"] for m in load_modules(conn)}
            module_counts = {}
            type_counts = {"s": 0, "m": 0, "k": 0}
            for r in all_rows:
                module_counts[r["module"]] = module_counts.get(r["module"], 0) + 1
                type_counts[r["type"]] = type_counts.get(r["type"], 0) + 1
            sql = base
            params = [client]
            if module != "all":
                sql += " AND q.module=?"
                params.append(module)
            if qtype in ("s", "m", "k"):
                sql += " AND q.type=?"
                params.append(qtype)
            total = conn.execute("SELECT COUNT(*) FROM questions q JOIN wrongbook w ON w.question_id=q.id "
                                 "WHERE w.client=? AND " + vis +
                                 (" AND q.module=?" if module != "all" else "") +
                                 (" AND q.type=?" if qtype in ("s", "m", "k") else ""),
                                 tuple(params)).fetchone()[0]
            sql += " ORDER BY w.created_at DESC"
            if paged:
                pages = max(1, (total + page_size - 1) // page_size)
                page = min(page, pages)
                sql += " LIMIT ? OFFSET ?"
                params += [page_size, (page - 1) * page_size]
            rows = conn.execute(sql, tuple(params)).fetchall()
            items = []
            for r in rows:
                q = row_to_question(r)
                try:
                    picked = json.loads(r["last_picked"] or "[]")
                except (TypeError, ValueError):
                    picked = []
                q["last_picked"] = picked if isinstance(picked, list) else []
                q["last_text"] = r["last_text"] or ""
                q["last_correct"] = r["last_correct"]
                q["last_at"] = r["last_at"]
                q["wrong_count"] = r["wrong_count"] or 1
                items.append(q)
            self.send_json({"ok": True, "data": {
                "count": total, "all_count": len(all_rows), "items": items,
                "page": page if paged else 1, "page_size": page_size,
                "total_pages": max(1, (total + page_size - 1) // page_size),
                "filter": {"module": module, "type": qtype},
                "categories": {
                    "modules": [{"id": k, "name": mods.get(k, k), "count": v}
                                for k, v in sorted(module_counts.items(), key=lambda x: (-x[1], x[0]))],
                    "types": type_counts,
                },
            }})
        finally:
            conn.close()

    def get_wrong_analysis(self, client):
        conn = connect()
        try:
            vis = visible_question_sql("q", owner_of_client(client))
            rows = conn.execute(
                "SELECT q.*, w.created_at FROM wrongbook w JOIN questions q ON w.question_id=q.id "
                "WHERE w.client=? AND " + vis + " ORDER BY w.created_at DESC", (client,)).fetchall()
            mods = {m["id"]: m["name"] for m in load_modules(conn)}
            type_labels = {"s": "单选概念混淆", "m": "多选漏选或多选", "k": "简答要点不全"}
            by_type = {k: 0 for k in ("s", "m", "k")}
            by_module = {}
            groups = {}
            for r in rows:
                q = row_to_question(r)
                qtype = q["type"]
                by_type[qtype] = by_type.get(qtype, 0) + 1
                mod = q["module"]
                if mod not in by_module:
                    by_module[mod] = {"id": mod, "name": mods.get(mod, mod), "count": 0}
                by_module[mod]["count"] += 1
                point = knowledge_point(q)
                key = (mod, point)
                if key not in groups:
                    groups[key] = {
                        "module": mod, "module_name": mods.get(mod, mod),
                        "point": point, "count": 0, "types": set(), "ids": [],
                        "question": q["question"], "explain": q["explain"], "keypoints": q["keypoints"],
                    }
                g = groups[key]
                g["count"] += 1
                g["types"].add(qtype)
                if q["id"] not in g["ids"]:
                    g["ids"].append(q["id"])
            points = []
            for g in groups.values():
                g["types"] = [type_labels.get(t, t) for t in sorted(g["types"])]
                g["type_code"] = next(iter([t for t in ("s", "m", "k") if any(
                    type_labels.get(t) == x for x in g["types"])]), "s")
                points.append(g)
            points.sort(key=lambda x: (-x["count"], x["module_name"], x["point"]))
            self.send_json({"ok": True, "data": {
                "count": len(rows), "by_type": by_type,
                "type_labels": type_labels,
                "by_module": sorted(by_module.values(), key=lambda x: (-x["count"], x["name"])),
                "knowledge_points": points[:12],
            }})
        finally:
            conn.close()

    def clear_wrong(self, client):
        conn = connect()
        try:
            n = conn.execute("SELECT COUNT(*) FROM wrongbook WHERE client=?", (client,)).fetchone()[0]
            conn.execute("DELETE FROM wrongbook WHERE client=?", (client,))
            conn.commit()
            self.send_json({"ok": True, "data": {"cleared": n}})
        finally:
            conn.close()

    def remove_wrong(self, client, qid):
        conn = connect()
        try:
            conn.execute("DELETE FROM wrongbook WHERE client=? AND question_id=?", (client, qid))
            conn.commit()
            self.send_json({"ok": True, "data": {"removed": qid}})
        finally:
            conn.close()
