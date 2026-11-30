#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""若依式 Controller：question_controller。"""
from backend.ruoyi.common.api import *  # noqa: F401,F403


class QuestionController:


    def _validate_question(self, data, need_id=True):
        qid = str(data.get("id") or "").strip()
        if need_id and not qid:
            raise ApiError("题目 id 不能为空")
        if qid and (len(qid) > 32 or any(ch not in "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_" for ch in qid)):
            raise ApiError("id 只能包含字母、数字、下划线和短横线，最长 32 位")
        module = str(data.get("module") or "").strip()
        if not module:
            raise ApiError("请选择模块")
        qtype = str(data.get("type") or "").strip()
        if qtype not in ("s", "m", "k"):
            raise ApiError("题型只能是 s(单选) / m(多选) / k(简答)")
        try:
            level = int(data.get("level") or 1)
        except (TypeError, ValueError):
            raise ApiError("级别只能是 1(初级)、2(中级) 或 3(高级)")
        if level not in (1, 2, 3):
            raise ApiError("级别只能是 1(初级)、2(中级) 或 3(高级)")
        question = str(data.get("question") or "").strip()
        if not question:
            raise ApiError("题干不能为空")
        options = data.get("options") or []
        if qtype in ("s", "m"):
            if not isinstance(options, list) or len(options) < 2:
                raise ApiError("选择题至少需要 2 个选项")
            if len(options) > 8:
                raise ApiError("选择题最多支持 8 个选项（A-H）")
            options = [str(o).strip() for o in options]
            if any(not o for o in options):
                raise ApiError("选项内容不能为空")
            answer = parse_answer(data.get("answer") or [])
            if not answer:
                raise ApiError("请设置正确答案")
            if any(i < 0 or i >= len(options) for i in answer):
                raise ApiError("正确答案下标越界")
            if qtype == "s" and len(answer) != 1:
                raise ApiError("单选题只能有一个正确答案")
            if qtype == "m" and len(answer) < 2:
                raise ApiError("多选题至少要有两个正确答案")
            keypoints, explain = [], str(data.get("explain") or "").strip()
        else:
            options = []
            answer = []
            raw_points = data.get("keypoints") or []
            if isinstance(raw_points, str):
                raw_points = re.split(r"[；;\n]", raw_points)
            if not isinstance(raw_points, list):
                raise ApiError("参考要点必须是数组")
            keypoints = [str(x).strip() for x in raw_points if str(x).strip()]
            if not keypoints:
                raise ApiError("简答题至少需要一条参考要点")
            explain = str(data.get("explain") or "").strip()
        reference_answer = str(data.get("reference_answer") or "").strip()
        if len(reference_answer) > 4000:
            raise ApiError("参考答案过长，请控制在 4000 字以内")
        return {
            "id": qid, "module": module, "level": level, "type": qtype, "question": question,
            "options": options, "answer": answer, "keypoints": keypoints, "explain": explain,
            "reference_answer": reference_answer,
        }

    def admin_list(self, query):
        user = self.require_user()
        conn = connect()
        try:
            bank = (query.get("bank", [""])[0] or "all").strip()
            if bank not in ("all", "official", "mine", "ai", "imported", "real") and not bank.startswith("cb_"):
                raise ApiError("题库来源只能是 all / official / mine / ai / imported / real / 自定义题库")
            try:
                page = max(1, int((query.get("page", ["1"])[0] or 1)))
            except (TypeError, ValueError):
                page = 1
            try:
                page_size = min(20, max(10, int((query.get("page_size", ["10"])[0] or 10))))
            except (TypeError, ValueError):
                page_size = 10
            owner_id = user["id"]
            vis = visible_question_sql("q", owner_id)
            base = "SELECT * FROM questions q WHERE " + vis
            params = []
            if bank == "official":
                base += " AND q.owner_id=0 AND q.module<>'real'"
            elif bank == "real":
                base += " AND q.module='real'"
            elif bank == "mine":
                base += " AND q.owner_id=?"
                params.append(owner_id)
            elif bank == "ai":
                base += " AND q.owner_id=? AND q.source='ai'"
                params.append(owner_id)
            elif bank == "imported":
                base += " AND q.owner_id=? AND q.source='manual'"
                params.append(owner_id)
            elif bank.startswith("cb_"):
                custom = conn.execute(
                    "SELECT 1 FROM custom_banks WHERE id=? AND owner_id=?", (bank, owner_id)
                ).fetchone()
                if not custom:
                    raise ApiError("自定义题库不存在或无权查看", 404)
                base += " AND q.owner_id=? AND q.bank_id=?"
                params.extend([owner_id, bank])
            module = (query.get("module", [""])[0] or "").strip()
            keyword = (query.get("keyword", [""])[0] or "").strip()
            filtered = base
            filter_params = list(params)
            if module and module != "all":
                filtered += " AND q.module=?"
                filter_params.append(module)
            if keyword:
                filtered += " AND (q.question LIKE ? OR q.id LIKE ?)"
                filter_params += ["%" + keyword + "%", "%" + keyword + "%"]
            total = conn.execute(filtered.replace("SELECT *", "SELECT COUNT(*)", 1),
                                 tuple(filter_params)).fetchone()[0]
            pages = max(1, (total + page_size - 1) // page_size)
            page = min(page, pages)
            rows = conn.execute(
                filtered + " ORDER BY q.module, q.id LIMIT ? OFFSET ?",
                tuple(filter_params + [page_size, (page - 1) * page_size])).fetchall()
            items = []
            for r in rows:
                q = row_to_question(r)
                q["reference_answer"] = (r["reference_answer"] if "reference_answer" in r.keys() else "") or ""
                q["is_mine"] = q["owner_id"] == owner_id
                q["can_edit"] = can_edit_question(r, user)
                q["child_count"] = conn.execute(
                    "SELECT COUNT(*) FROM questions c WHERE c.parent_id=? AND " +
                    visible_question_sql("c", owner_id), (q["id"],)).fetchone()[0]
                items.append(q)

            def scope_count(extra="", extra_params=()):
                return conn.execute("SELECT COUNT(*) FROM questions q WHERE " + vis + extra,
                                    tuple(extra_params)).fetchone()[0]

            official = scope_count(" AND q.owner_id=0 AND q.module<>'real'")
            mine = scope_count(" AND q.owner_id=?", (owner_id,))
            ai = scope_count(" AND q.owner_id=? AND q.source='ai'", (owner_id,))
            imported = scope_count(" AND q.owner_id=? AND q.source='manual'", (owner_id,))
            real = scope_count(" AND q.module='real'")
            self.send_json({"ok": True, "data": {
                "count": total, "bank": bank, "items": items,
                "page": page, "page_size": page_size, "total_pages": pages,
                "banks": {"official": {"count": official}, "mine": {"count": mine},
                          "ai": {"count": ai}, "imported": {"count": imported},
                          "real": {"count": real},
                          "custom": [{
                              "id": b["id"], "name": b["name"],
                              "count": scope_count(" AND q.owner_id=? AND q.bank_id=?", (owner_id, b["id"])),
                          } for b in conn.execute(
                              "SELECT id,name FROM custom_banks WHERE owner_id=? ORDER BY created_at,id",
                              (owner_id,)).fetchall()]},
            }})
        finally:
            conn.close()

    def bank_list(self):
        user = self.require_user()
        conn = connect()
        try:
            rows = conn.execute(
                "SELECT id,name,created_at FROM custom_banks WHERE owner_id=? ORDER BY created_at,id",
                (user["id"],)).fetchall()
            banks = []
            for r in rows:
                n = conn.execute(
                    "SELECT COUNT(*) FROM questions WHERE owner_id=? AND bank_id=?",
                    (user["id"], r["id"])).fetchone()[0]
                banks.append({"id": r["id"], "name": r["name"], "count": n,
                              "created_at": r["created_at"] or ""})
            self.send_json({"ok": True, "data": {"banks": banks}})
        finally:
            conn.close()

    def bank_create(self):
        body = self.read_json()
        user = self.require_user()
        name = str(body.get("name") or "").strip()
        if not name:
            raise ApiError("题库名称不能为空")
        if len(name) > 20:
            raise ApiError("题库名称最多 20 个字")
        if name in ("默认题库", "真实模拟题库", "AI 题库", "导入题库", "我的全部题库", "全部题库"):
            raise ApiError("该名称已被默认题库占用，请换一个名称")
        conn = connect()
        try:
            if conn.execute(
                "SELECT 1 FROM custom_banks WHERE owner_id=? AND lower(name)=lower(?)",
                (user["id"], name)).fetchone():
                raise ApiError("已有同名自定义题库", 409)
            bid = "cb_" + uuid.uuid4().hex[:12]
            ts = now_iso()
            conn.execute(
                "INSERT INTO custom_banks(id,owner_id,name,created_at,updated_at) VALUES(?,?,?,?,?)",
                (bid, user["id"], name, ts, ts))
            conn.commit()
            self.send_json({"ok": True, "data": {"id": bid, "name": name, "count": 0}})
        finally:
            conn.close()

    def bank_delete(self, bid):
        user = self.require_user()
        conn = connect()
        try:
            row = conn.execute(
                "SELECT * FROM custom_banks WHERE id=? AND owner_id=?", (bid, user["id"])
            ).fetchone()
            if not row:
                raise ApiError("自定义题库不存在或无权删除", 404)
            # 默认语义是“删分组不删题”：只解除题目归组，题目仍保留在个人题库。
            n = conn.execute(
                "SELECT COUNT(*) FROM questions WHERE owner_id=? AND bank_id=?",
                (user["id"], bid)).fetchone()[0]
            conn.execute("UPDATE questions SET bank_id='' WHERE owner_id=? AND bank_id=?",
                         (user["id"], bid))
            conn.execute("DELETE FROM custom_banks WHERE id=? AND owner_id=?", (bid, user["id"]))
            conn.commit()
            self.send_json({"ok": True, "data": {"deleted": bid, "name": row["name"],
                                                "unassigned": n}})
        finally:
            conn.close()

    def admin_create(self):
        body = self.read_json()
        data = self._validate_question(body)
        user = self.require_user()
        scope = (body.get("scope") or ("official" if user["role"] == "admin" else "mine")).strip()
        if scope not in ("official", "mine"):
            raise ApiError("题库范围只能是 official / mine")
        if scope == "official" and user["role"] != "admin":
            raise ApiError("只有管理员可以向公共题库新增题目", 403)
        owner_id = 0 if scope == "official" else int(user["id"])
        source = "official" if owner_id == 0 else (body.get("source") or "manual")
        if source not in ("ai", "manual", "official"):
            raise ApiError("题目来源不正确")
        bank_id = str(body.get("bank_id") or "").strip()
        if bank_id and owner_id == 0:
            raise ApiError("公共题库不能归入自定义题库")
        conn = connect()
        try:
            if bank_id and not conn.execute(
                "SELECT 1 FROM custom_banks WHERE id=? AND owner_id=?", (bank_id, owner_id)
            ).fetchone():
                raise ApiError("自定义题库不存在或无权使用", 404)
            if conn.execute("SELECT 1 FROM questions WHERE id=?", (data["id"],)).fetchone():
                raise ApiError("题目 id 已存在", 409)
            ts = now_iso()
            conn.execute(
                "INSERT INTO questions(id,module,level,type,question,options,answer,keypoints,explain,reference_answer,owner_id,source,bank_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (data["id"], data["module"], data["level"], data["type"], data["question"],
                 json.dumps(data["options"], ensure_ascii=False), json.dumps(data["answer"]),
                 json.dumps(data["keypoints"], ensure_ascii=False), data["explain"],
                 data["reference_answer"], owner_id, source, bank_id, ts, ts),
            )
            conn.commit()
            self.send_json({"ok": True, "data": {
                "created": data["id"], "owner_id": owner_id, "source": source, "bank_id": bank_id,
            }})
        finally:
            conn.close()

    def admin_update(self, qid):
        user = self.require_user()
        body = self.read_json()
        data = self._validate_question(body, need_id=False)
        conn = connect()
        try:
            row = conn.execute("SELECT * FROM questions WHERE id=?", (qid,)).fetchone()
            if not row:
                raise ApiError("题目不存在", 404)
            if not can_edit_question(row, user):
                raise ApiError("无权修改该题目；公共题库仅管理员可编辑，个人题库仅本人可编辑", 403)
            bank_id = (row["bank_id"] if "bank_id" in row.keys() else "") or ""
            if "bank_id" in body:
                bank_id = str(body.get("bank_id") or "").strip()
                if bank_id:
                    if int(row["owner_id"] or 0) == 0:
                        raise ApiError("公共题库不能归入自定义题库")
                    if not conn.execute(
                        "SELECT 1 FROM custom_banks WHERE id=? AND owner_id=?",
                        (bank_id, int(row["owner_id"] or 0))).fetchone():
                        raise ApiError("自定义题库不存在或无权使用", 404)
            conn.execute(
                "UPDATE questions SET module=?,level=?,type=?,question=?,options=?,answer=?,keypoints=?,explain=?,reference_answer=?,bank_id=?,updated_at=? WHERE id=?",
                (data["module"], data["level"], data["type"], data["question"],
                 json.dumps(data["options"], ensure_ascii=False), json.dumps(data["answer"]),
                 json.dumps(data["keypoints"], ensure_ascii=False), data["explain"],
                 data["reference_answer"], bank_id, now_iso(), qid),
            )
            conn.commit()
            self.send_json({"ok": True, "data": {"updated": qid, "bank_id": bank_id}})
        finally:
            conn.close()

    def admin_delete(self, qid):
        user = self.require_user()
        conn = connect()
        try:
            row = conn.execute("SELECT * FROM questions WHERE id=?", (qid,)).fetchone()
            if not row:
                raise ApiError("题目不存在", 404)
            if not can_edit_question(row, user):
                raise ApiError("无权删除该题目；公共题库仅管理员可删除，个人题库仅本人可删除", 403)
            # 先收集所有层级的下级追问，避免只删直接子题、留下孙级追问和孤立回答。
            ids = [qid]
            frontier = [qid]
            depth = 0
            while frontier and depth < 12:
                placeholders = ",".join("?" for _ in frontier)
                children = [r["id"] for r in conn.execute(
                    "SELECT id FROM questions WHERE parent_id IN (%s)" % placeholders,
                    tuple(frontier)).fetchall()]
                children = [cid for cid in children if cid not in ids]
                if not children:
                    break
                ids.extend(children)
                frontier = children
                depth += 1
            if len(ids) > 2000:
                raise ApiError("该题目关联的追问过多，请先清理追问后再删除")
            for aid in ids:
                conn.execute("DELETE FROM followup_answers WHERE question_id=?", (aid,))
                conn.execute("DELETE FROM wrongbook WHERE question_id=?", (aid,))
            for aid in reversed(ids):
                conn.execute("DELETE FROM questions WHERE id=?", (aid,))
            conn.commit()
            self.send_json({"ok": True, "data": {"deleted": qid, "descendants": len(ids) - 1}})
        finally:
            conn.close()

    def admin_import(self):
        body = self.read_json()
        items = body.get("questions")
        if not isinstance(items, list) or not items:
            raise ApiError("请提供 questions 数组")
        user = self.require_user()
        scope = (body.get("scope") or ("official" if user["role"] == "admin" else "mine")).strip()
        if scope not in ("official", "mine"):
            raise ApiError("题库范围只能是 official / mine")
        if scope == "official" and user["role"] != "admin":
            raise ApiError("只有管理员可以向公共题库导入题目", 403)
        owner_id = 0 if scope == "official" else int(user["id"])
        source = "official" if owner_id == 0 else (body.get("source") or "manual")
        if source not in ("ai", "manual", "official"):
            raise ApiError("题目来源不正确")
        bank_id = str(body.get("bank_id") or "").strip()
        if bank_id and owner_id == 0:
            raise ApiError("公共题库不能归入自定义题库")
        conn = connect()
        created = updated = 0
        try:
            if bank_id and not conn.execute(
                "SELECT 1 FROM custom_banks WHERE id=? AND owner_id=?", (bank_id, owner_id)
            ).fetchone():
                raise ApiError("自定义题库不存在或无权使用", 404)
            ts = now_iso()
            # 模块可随题库一起导入：公共模块只允许管理员维护，个人导入不污染公共模块。
            mods = body.get("modules")
            if isinstance(mods, list) and user["role"] == "admin" and scope == "official":
                for m in mods:
                    if not isinstance(m, dict):
                        continue
                    mid = (m.get("id") or "").strip()
                    if not mid:
                        continue
                    conn.execute(
                        "INSERT OR REPLACE INTO modules(id,name,en,description,notes) VALUES(?,?,?,?,?)",
                        (mid, (m.get("name") or mid).strip(), m.get("en") or "",
                         m.get("description") or "",
                         json.dumps(m.get("notes") or [], ensure_ascii=False)),
                    )

            def unique_id(base):
                prefix = ("u%d-" % owner_id) if owner_id else "pub-"
                candidate = (prefix + base)[:32]
                n = 2
                while conn.execute("SELECT 1 FROM questions WHERE id=?", (candidate,)).fetchone():
                    suffix = "-%d" % n
                    candidate = ((prefix + base)[:32 - len(suffix)]) + suffix
                    n += 1
                return candidate

            for raw in items:
                data = self._validate_question(raw)
                row = conn.execute("SELECT * FROM questions WHERE id=?", (data["id"],)).fetchone()
                if row:
                    if can_edit_question(row, user):
                        conn.execute(
                            "UPDATE questions SET module=?,level=?,type=?,question=?,options=?,answer=?,keypoints=?,explain=?,reference_answer=?,bank_id=?,updated_at=? WHERE id=?",
                            (data["module"], data["level"], data["type"], data["question"],
                             json.dumps(data["options"], ensure_ascii=False), json.dumps(data["answer"]),
                             json.dumps(data["keypoints"], ensure_ascii=False), data["explain"],
                             data["reference_answer"], bank_id, ts, data["id"]))
                        updated += 1
                        continue
                    # 别的账号已占用同一个题目 id：为当前账号重新分配 id，绝不覆盖他人题目。
                    data["id"] = unique_id(data["id"])
                conn.execute(
                    "INSERT INTO questions(id,module,level,type,question,options,answer,keypoints,explain,reference_answer,owner_id,source,bank_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    (data["id"], data["module"], data["level"], data["type"], data["question"],
                     json.dumps(data["options"], ensure_ascii=False), json.dumps(data["answer"]),
                     json.dumps(data["keypoints"], ensure_ascii=False), data["explain"],
                     data["reference_answer"], owner_id, source, bank_id, ts, ts))
                created += 1
            conn.commit()
            self.send_json({"ok": True, "data": {
                "created": created, "updated": updated, "scope": scope,
                "owner_id": owner_id, "source": source,
            }})
        finally:
            conn.close()

    def admin_export(self, query=None):
        user = self.require_user()
        bank = ((query or {}).get("bank", [""])[0] or "all").strip()
        if bank not in ("all", "official", "mine", "ai", "imported", "real") and not bank.startswith("cb_"):
            raise ApiError("题库来源只能是 all / official / mine / ai / imported / real / 自定义题库")
        conn = connect()
        try:
            modules = load_modules(conn)
            sql = "SELECT * FROM questions q WHERE " + visible_question_sql("q", user["id"])
            params = []
            if bank == "official":
                sql += " AND q.owner_id=0 AND q.module<>'real'"
            elif bank == "real":
                sql += " AND q.module='real'"
            elif bank == "mine":
                sql += " AND q.owner_id=?"
                params.append(user["id"])
            elif bank == "ai":
                sql += " AND q.owner_id=? AND q.source='ai'"
                params.append(user["id"])
            elif bank == "imported":
                sql += " AND q.owner_id=? AND q.source='manual'"
                params.append(user["id"])
            elif bank.startswith("cb_"):
                if not conn.execute("SELECT 1 FROM custom_banks WHERE id=? AND owner_id=?",
                                    (bank, user["id"])).fetchone():
                    raise ApiError("自定义题库不存在或无权导出", 404)
                sql += " AND q.owner_id=? AND q.bank_id=?"
                params.extend([user["id"], bank])
            sql += " ORDER BY q.module, q.id"
            rows = conn.execute(sql, params).fetchall()
            items = [row_to_question(r) for r in rows]
            self.send_json({"ok": True, "data": {"modules": [
                {"id": m["id"], "name": m["name"], "en": m["en"], "description": m["description"], "notes": m["notes"]} for m in modules
            ], "questions": items}})
        finally:
            conn.close()

    def question_thread(self, qid, query=None):
        """读取一道题及其追问链路；子追问会向上找到原题。"""
        user = self.require_user()
        session_id = ((query or {}).get("session_id", [""])[0] or "").strip()[:80]
        scope = ((query or {}).get("scope", [""])[0] or "").strip().lower()
        conn = connect()
        try:
            vis = visible_question_sql("q", user["id"])
            row = conn.execute("SELECT * FROM questions q WHERE q.id=? AND " + vis,
                               (qid,)).fetchone()
            if not row:
                raise ApiError("题目不存在或无权查看", 404)
            depth = 0
            while (row["parent_id"] or "") and depth < 12:
                parent = conn.execute("SELECT * FROM questions q WHERE q.id=? AND " + vis,
                                      (row["parent_id"],)).fetchone()
                if not parent:
                    break
                row = parent
                depth += 1
            root = row_to_question(row)
            base_sql = ("SELECT * FROM questions q WHERE q.parent_id=? AND " + vis)
            params = [root["id"]]
            if scope == "session" and session_id:
                base_sql += " AND q.origin_session=?"
                params.append(session_id)
            rows = conn.execute(base_sql + " ORDER BY q.created_at, q.id", params).fetchall()
            followups = []
            for r in rows:
                item = row_to_question(r)
                ans = None
                if session_id:
                    ans = conn.execute(
                        "SELECT text, updated_at, session_id FROM followup_answers "
                        "WHERE question_id=? AND owner_id=? AND session_id=?",
                        (item["id"], user["id"], session_id)).fetchone()
                    # 答题页按会话隔离时，绝不能回退展示其他会话的回答。
                    if not ans and scope != "session":
                        ans = conn.execute(
                            "SELECT text, updated_at, session_id FROM followup_answers "
                            "WHERE question_id=? AND owner_id=? ORDER BY updated_at DESC LIMIT 1",
                            (item["id"], user["id"])).fetchone()
                else:
                    ans = conn.execute(
                        "SELECT text, updated_at, session_id FROM followup_answers "
                        "WHERE question_id=? AND owner_id=? ORDER BY updated_at DESC LIMIT 1",
                        (item["id"], user["id"])).fetchone()
                item["answer"] = (ans["text"] if ans else "") or ""
                item["answer_at"] = (ans["updated_at"] if ans else "") or ""
                item["answer_session"] = (ans["session_id"] if ans else "") or ""
                followups.append(item)
            self.send_json({"ok": True, "data": {
                "parent": root, "followups": followups, "count": len(followups),
            }})
        finally:
            conn.close()

    def save_followup_answer(self):
        """保存候选人对某条追问的回答。"""
        body = self.read_json()
        user = self.require_user()
        qid = str(body.get("question_id") or "").strip()
        session_id = str(body.get("session_id") or "").strip()[:80]
        text = str(body.get("text") or "").strip()
        if not qid:
            raise ApiError("缺少追问 id")
        if len(text) > 4000:
            raise ApiError("追问回答不能超过 4000 字")
        conn = connect()
        try:
            row = conn.execute("SELECT * FROM questions q WHERE q.id=? AND " +
                               visible_question_sql("q", user["id"]), (qid,)).fetchone()
            if not row:
                raise ApiError("追问不存在或无权查看", 404)
            if not (row["parent_id"] or ""):
                raise ApiError("该题不是追问，不能保存追问回答")
            if not session_id:
                session_id = "manual-%d" % user["id"]
            conn.execute(
                "INSERT OR REPLACE INTO followup_answers(session_id,question_id,owner_id,text,updated_at) "
                "VALUES(?,?,?,?,?)",
                (session_id, qid, user["id"], text, now_iso()))
            conn.commit()
            self.send_json({"ok": True, "data": {
                "saved": qid, "session_id": session_id, "chars": len(text),
            }})
        finally:
            conn.close()
