#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""若依式 Controller：meta_controller。"""
from backend.ruoyi.common.api import *  # noqa: F401,F403


class MetaController:


    def get_meta(self):
        conn = connect()
        try:
            user = auth_user(self)
            owner_id = user["id"] if user else None
            modules = load_modules(conn)

            def load_bank(where_sql, params=()):
                bank = {"count": 0, "levels": {}, "types": {}, "modules": {}}
                for r in conn.execute(
                    "SELECT module,level,type,COUNT(*) n FROM questions WHERE COALESCE(parent_id,'')='' AND " + where_sql +
                    " GROUP BY module,level,type", params
                ):
                    n = int(r["n"] or 0)
                    bank["count"] += n
                    bank["levels"][str(r["level"])] = bank["levels"].get(str(r["level"]), 0) + n
                    bank["types"][r["type"]] = bank["types"].get(r["type"], 0) + n
                    item = bank["modules"].setdefault(r["module"], {"count": 0, "levels": {}, "types": {}})
                    item["count"] += n
                    item["levels"][str(r["level"])] = item["levels"].get(str(r["level"]), 0) + n
                    item["types"][r["type"]] = item["types"].get(r["type"], 0) + n
                return bank

            official = load_bank("owner_id=0 AND module<>'real'")
            real_public = load_bank("owner_id=0 AND module='real'")
            empty_bank = {"count": 0, "levels": {}, "types": {}, "modules": {}}
            mine = load_bank("owner_id=?", (owner_id,)) if owner_id else dict(empty_bank)
            ai = load_bank("owner_id=? AND source='ai'", (owner_id,)) if owner_id else dict(empty_bank)
            imported = load_bank("owner_id=? AND source='manual'", (owner_id,)) if owner_id else dict(empty_bank)
            real = (load_bank("module='real' AND (owner_id=0 OR owner_id=?)", (owner_id,))
                    if owner_id else real_public)
            custom_banks = []
            custom_stats = {}
            if owner_id:
                for b in conn.execute(
                    "SELECT id,name FROM custom_banks WHERE owner_id=? ORDER BY created_at,id",
                    (owner_id,)
                ).fetchall():
                    st = load_bank("owner_id=? AND bank_id=?", (owner_id, b["id"]))
                    custom_stats[b["id"]] = st
                    custom_banks.append({"id": b["id"], "name": b["name"], "count": st["count"]})
            for m in modules:
                o = official["modules"].get(m["id"], {"count": 0, "levels": {}, "types": {}})
                p = mine["modules"].get(m["id"], {"count": 0, "levels": {}, "types": {}})
                a = ai["modules"].get(m["id"], {"count": 0, "levels": {}, "types": {}})
                imp = imported["modules"].get(m["id"], {"count": 0, "levels": {}, "types": {}})
                rp = real_public["modules"].get(m["id"], {"count": 0, "levels": {}, "types": {}})
                r = real["modules"].get(m["id"], {"count": 0, "levels": {}, "types": {}})
                m["count"] = int(o["count"]) + int(p["count"]) + int(rp["count"])
                m["levels"] = {
                    str(level): (int(o["levels"].get(str(level), 0)) + int(p["levels"].get(str(level), 0))
                                 + int(rp["levels"].get(str(level), 0)))
                    for level in ("1", "2", "3")
                }
                m["banks"] = {"official": o, "mine": p, "ai": a, "imported": imp,
                              "real": r if m["id"] == "real" else {"count": 0, "levels": {}, "types": {}}}
                for bid, st in custom_stats.items():
                    m["banks"][bid] = st["modules"].get(
                        m["id"], {"count": 0, "levels": {}, "types": {}})
            if not user:
                for m in modules:
                    m.pop("notes", None)

            def summarize(bank):
                return {
                    "questions": bank["count"],
                    "junior": bank["levels"].get("1", 0),
                    "mid": bank["levels"].get("2", 0),
                    "senior": bank["levels"].get("3", 0),
                }

            by_level = {
                k: official["levels"].get(k, 0) + mine["levels"].get(k, 0) + real_public["levels"].get(k, 0)
                for k in ("1", "2", "3")
            }
            by_type = {}
            for source in (official["types"], mine["types"], real_public["types"]):
                for t, n in source.items():
                    by_type[t] = by_type.get(t, 0) + n
            derived = int(conn.execute(
                "SELECT COUNT(*) FROM questions WHERE COALESCE(parent_id,'')<>'' "
                "AND (owner_id=0 OR owner_id=?)", (owner_id or 0,)).fetchone()[0] or 0)
            active = official["count"] + mine["count"] + real_public["count"]
            self.send_json({"ok": True, "data": {
                "modules": modules,
                "totals": {
                    "questions": active,
                    "official": official["count"],
                    "personal": mine["count"],
                    "real_public": real_public["count"],
                    "derived": derived,
                    "all": active + derived,
                    "junior": by_level.get("1", 0), "mid": by_level.get("2", 0),
                    "senior": by_level.get("3", 0),
                    "types": by_type,
                },
                "banks": {"official": summarize(official), "mine": summarize(mine),
                          "ai": summarize(ai), "imported": summarize(imported),
                          "real": summarize(real),
                          "custom": [{"id": b["id"], "name": b["name"], "questions": b["count"]}
                                     for b in custom_banks]},
                "levels": LEVEL_NAMES,
            }})
        finally:
            conn.close()

    def get_stats(self, client):
        conn = connect()
        try:
            owner_id = owner_of_client(client)
            vis = visible_question_sql("q", owner_id)
            answered = conn.execute(
                "SELECT COUNT(*) FROM answers a JOIN sessions s ON a.session_id=s.id "
                "JOIN questions q ON a.question_id=q.id WHERE s.client=? AND " + vis, (client,)).fetchone()[0]
            correct = conn.execute(
                "SELECT COUNT(*) FROM answers a JOIN sessions s ON a.session_id=s.id "
                "JOIN questions q ON a.question_id=q.id WHERE s.client=? AND a.correct=1 AND " + vis,
                (client,)).fetchone()[0]
            by_mod = {}
            for r in conn.execute(
                "SELECT q.module module, COUNT(*) n, SUM(a.correct) c, SUM(a.score) sc FROM answers a "
                "JOIN sessions s ON a.session_id=s.id JOIN questions q ON a.question_id=q.id "
                "WHERE s.client=? AND " + vis + " GROUP BY q.module", (client,)
            ):
                by_mod[r["module"]] = {
                    "answered": r["n"], "correct": r["c"] or 0,
                    "score": round(float(r["sc"] or 0), 2),
                    "accuracy": round(float(r["sc"] or 0) / r["n"] * 100) if r["n"] else 0,
                }
            wrong = conn.execute(
                "SELECT COUNT(*) FROM wrongbook w JOIN questions q ON w.question_id=q.id "
                "WHERE w.client=? AND " + vis, (client,)).fetchone()[0]
            recent = [{
                "id": r["id"], "mode": r["mode"], "module": r["module"], "score": r["score"],
                "total": r["total"], "used": r["used_sec"], "finished_at": r["finished_at"],
            } for r in conn.execute(
                "SELECT * FROM sessions WHERE client=? AND finished_ts IS NOT NULL ORDER BY finished_ts DESC LIMIT 40", (client,))]
            self.send_json({"ok": True, "data": {
                "answered": answered, "correct": correct,
                "accuracy": round(correct / answered * 100) if answered else 0,
                "wrong_count": wrong, "by_module": by_mod, "recent": recent,
            }})
        finally:
            conn.close()

    def clear_history(self, client):
        conn = connect()
        try:
            n = conn.execute("SELECT COUNT(*) FROM sessions WHERE client=?", (client,)).fetchone()[0]
            conn.execute("DELETE FROM followup_answers WHERE session_id IN "
                         "(SELECT id FROM sessions WHERE client=?)", (client,))
            conn.execute("DELETE FROM answers WHERE session_id IN (SELECT id FROM sessions WHERE client=?)", (client,))
            conn.execute("DELETE FROM session_items WHERE session_id IN (SELECT id FROM sessions WHERE client=?)", (client,))
            conn.execute("DELETE FROM sessions WHERE client=?", (client,))
            conn.commit()
            self.send_json({"ok": True, "data": {"cleared": n}})
        finally:
            conn.close()
