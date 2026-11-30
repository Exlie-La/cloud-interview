#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""若依式 Controller：session_controller。"""
from backend.ruoyi.common.api import *  # noqa: F401,F403


class SessionController:


    def create_session(self, client):
        body = self.read_json()
        mode = body.get("mode") or "interview"
        bank = (body.get("bank") or "official").strip()
        level = body.get("level") or "mix"
        count = body.get("count")
        if count is None or count == "":
            count = 10
        raw_modules = body.get("modules")
        legacy_module = str(body.get("module") or "all")
        if isinstance(raw_modules, list):
            mods = [str(x).strip() for x in raw_modules if str(x).strip()]
        elif legacy_module != "all":
            mods = [legacy_module]
        else:
            mods = []
        mods = list(dict.fromkeys(mods))
        if mode not in ("interview", "practice", "real"):
            raise ApiError("mode 只能是 interview / practice / real")
        if not owner_of_client(client) and mode != "interview":
            raise ApiError("游客仅可体验标准模拟面试，专项练习与真实模拟请登录后使用", 403)
        if bank not in ("official", "mine", "ai", "imported", "real", "all") and not bank.startswith("cb_"):
            raise ApiError("题库来源只能是 official / mine / ai / imported / real / all / 自定义题库")
        if bank in ("mine", "ai", "imported") and not owner_of_client(client):
            raise ApiError("请先登录后使用个人题库", 401)
        if bank.startswith("cb_") and not owner_of_client(client):
            raise ApiError("请先登录后使用自定义题库", 401)
        if not owner_of_client(client) and bank != "official":
            raise ApiError("游客仅可使用默认题库，其他题库请登录后使用", 403)
        if level not in ("junior", "mid", "senior", "mix"):
            raise ApiError("level 只能是 junior / mid / senior / mix")
        try:
            count = int(count)
        except (TypeError, ValueError):
            raise ApiError("count 必须是整数")
        if not 1 <= count <= 100:
            raise ApiError("题量需在 1-100 之间")
        if mode == "real" and count > 30:
            raise ApiError("真实模拟题量需在 1-30 之间")

        conn = connect()
        try:
            if mods:
                known = {r["id"] for r in conn.execute("SELECT id FROM modules")}
                unknown = [m for m in mods if m not in known]
                if unknown:
                    raise ApiError("模块不存在：%s" % "、".join(unknown))
            module = "all" if not mods else (mods[0] if len(mods) == 1 else "multi")

            ids = body.get("ids")
            if ids is not None:
                if not isinstance(ids, list) or not (1 <= len(ids) <= 100):
                    raise ApiError("ids 必须是 1-100 个题目标识的数组")
                ids = list(dict.fromkeys([str(x) for x in ids]))
                if mode == "real" and len(ids) > 30:
                    raise ApiError("真实模拟题量需在 1-30 之间")
                picked = []
                owner_id = owner_of_client(client)
                for qid in ids:
                    row = conn.execute(
                        "SELECT * FROM questions WHERE id=? AND " +
                        visible_question_sql("questions", owner_id), (qid,)).fetchone()
                    if not row:
                        raise ApiError("题目不存在：%s" % qid, 404)
                    if row["parent_id"]:
                        raise ApiError("追问是原题的附属子题，不能单独成卷")
                    picked.append(row)
                module, take = "custom", len(picked)
            else:
                owner_id = owner_of_client(client)
                sql = ("SELECT * FROM questions WHERE parent_id='' AND " +
                       visible_question_sql("questions", owner_id))
                params = []
                if bank == "official":
                    sql += " AND owner_id=0 AND module<>'real'"
                elif bank == "real":
                    sql += " AND module='real'"
                elif bank == "mine":
                    sql += " AND owner_id=?"
                    params.append(owner_id)
                elif bank == "ai":
                    sql += " AND owner_id=? AND source='ai'"
                    params.append(owner_id)
                elif bank == "imported":
                    sql += " AND owner_id=? AND source='manual'"
                    params.append(owner_id)
                elif bank.startswith("cb_"):
                    if not conn.execute(
                        "SELECT 1 FROM custom_banks WHERE id=? AND owner_id=?", (bank, owner_id)
                    ).fetchone():
                        raise ApiError("自定义题库不存在或无权使用", 404)
                    sql += " AND owner_id=? AND bank_id=?"
                    params.extend([owner_id, bank])
                if mods:
                    sql += " AND module IN (%s)" % ",".join("?" for _ in mods)
                    params.extend(mods)
                if level != "mix":
                    sql += " AND level=?"
                    params.append({"junior": 1, "mid": 2, "senior": 3}[level])
                rows = conn.execute(sql, params).fetchall()
                if not rows:
                    raise ApiError("该筛选下没有题目")
                take = min(count, len(rows))
                by_mod = {}
                for r in rows:
                    by_mod.setdefault(r["module"], []).append(r)
                for bucket in by_mod.values():
                    random.shuffle(bucket)
                keys = list(by_mod.keys())
                random.shuffle(keys)
                picked = []
                while len(picked) < take:
                    added = False
                    for key in keys:
                        if by_mod[key]:
                            picked.append(by_mod[key].pop())
                            added = True
                            if len(picked) >= take:
                                break
                    if not added:
                        break
                random.shuffle(picked)

            sid = uuid.uuid4().hex[:12]
            ts = time.time()
            conn.execute(
                "INSERT INTO sessions(id,client,mode,module,level,total,started_at,started_ts) VALUES(?,?,?,?,?,?,?,?)",
                (sid, client, mode, module, level, take, now_iso(), ts),
            )
            for i, r in enumerate(picked):
                conn.execute("INSERT INTO session_items(session_id,ord,question_id) VALUES(?,?,?)", (sid, i, r["id"]))
            conn.commit()

            questions = [row_to_question(r, include_answer=False) for r in picked]
            self.send_json({"ok": True, "data": {
                "session": {"id": sid, "mode": mode, "module": module, "level": level,
                            "bank": bank, "total": take, "started_at": now_iso()},
                "questions": questions,
            }})
        finally:
            conn.close()

    def get_session(self, sid, client):
        conn = connect()
        try:
            s = conn.execute("SELECT * FROM sessions WHERE id=? AND client=?", (sid, client)).fetchone()
            if not s:
                raise ApiError("会话不存在或不属于当前账号", 404)
            rows = conn.execute(
                "SELECT q.* FROM session_items i JOIN questions q ON i.question_id=q.id "
                "WHERE i.session_id=? AND " + visible_question_sql("q", owner_of_client(client)) +
                " ORDER BY i.ord", (sid,)
            ).fetchall()
            answered = {r["question_id"] for r in conn.execute("SELECT question_id FROM answers WHERE session_id=?", (sid,))}
            answer_rows = conn.execute(
                "SELECT question_id,picked,self_assessment,text FROM answers WHERE session_id=? ORDER BY answered_at",
                (sid,)).fetchall()
            saved_answers = [{
                "question_id": r["question_id"],
                "picked": json.loads(r["picked"] or "[]"),
                "self_assessment": r["self_assessment"] or "",
                "text": r["text"] or "",
            } for r in answer_rows]
            self.send_json({"ok": True, "data": {
                "session": {"id": s["id"], "mode": s["mode"], "module": s["module"], "level": s["level"],
                            "total": s["total"], "score": s["score"], "finished": s["finished_ts"] is not None,
                            "answered": len(answered)},
                "questions": [row_to_question(r, include_answer=False) for r in rows],
                "answers": saved_answers,
            }})
        finally:
            conn.close()

    def submit_answer(self, sid, client):
        body = self.read_json()
        qid = (body.get("question_id") or "").strip()
        picked = parse_answer(body.get("picked") or [])
        self_assessment = body.get("self_assessment")
        text = (body.get("text") or "").strip()[:4000]
        if not qid:
            raise ApiError("缺少 question_id")

        conn = connect()
        try:
            s = conn.execute("SELECT * FROM sessions WHERE id=? AND client=?", (sid, client)).fetchone()
            if not s:
                raise ApiError("会话不存在或不属于当前用户", 404)
            if s["finished_ts"] is not None:
                raise ApiError("会话已结束")
            row = conn.execute(
                "SELECT q.* FROM session_items i JOIN questions q ON i.question_id=q.id "
                "WHERE i.session_id=? AND i.question_id=? AND " +
                visible_question_sql("q", owner_of_client(client)), (sid, qid)).fetchone()
            if not row:
                raise ApiError("该题不属于本次会话")
            q = row_to_question(row)
            answer = q["answer"]

            if q["type"] == "k":
                if self_assessment not in ("full", "part", "none"):
                    raise ApiError("简答题需要 self_assessment：full / part / none")
                if not text:
                    raise ApiError("简答题请先写下作答要点")
            else:
                if not picked:
                    raise ApiError("请至少选择一个选项")
                if any(i < 0 or i >= len(q["options"]) for i in picked):
                    raise ApiError("选项下标越界")

            correct, score = score_answer(q["type"], answer, picked, self_assessment)
            conn.execute(
                "INSERT OR REPLACE INTO answers(session_id,question_id,picked,self_assessment,text,correct,score,answered_at) VALUES(?,?,?,?,?,?,?,?)",
                (sid, qid, json.dumps(picked), self_assessment, text, correct, score, now_iso()),
            )
            conn.commit()

            # 答案与对错只在最终提交后的报告里展示；这里绝不回传正确答案。
            self.send_json({"ok": True, "data": {"recorded": True, "reveal": False}})
        finally:
            conn.close()

    def _ai_config_for(self, conn, owner_id):
        if not owner_id:
            return None
        row = conn.execute("SELECT * FROM ai_settings WHERE user_id=?", (owner_id,)).fetchone()
        if not row:
            return None
        try:
            base = normalize_ai_base(row["base_url"] or "")
        except ApiError:
            return None
        model = (row["model"] or "").strip()
        if not base or not model:
            return None
        return {"base_url": base, "api_key": row["api_key"] or "", "model": model}

    def _real_eval_context(self, conn, s):
        """收集真实模拟的主问题、候选人作答与追问作答，供 AI 客观评分。"""
        owner_id = owner_of_client(s["client"])
        rows = conn.execute(
            "SELECT q.*, i.ord, a.text AS answer_text, a.score AS old_score "
            "FROM session_items i JOIN questions q ON i.question_id=q.id "
            "LEFT JOIN answers a ON a.session_id=i.session_id AND a.question_id=q.id "
            "WHERE i.session_id=? AND " + visible_question_sql("q", owner_id) +
            " ORDER BY i.ord", (s["id"],)).fetchall()
        contexts = []
        for r in rows:
            kps = json.loads(r["keypoints"] or "[]")
            if not isinstance(kps, list):
                kps = []
            followups = []
            if r["type"] == "k":
                fu_rows = conn.execute(
                    "SELECT q.id, q.question, COALESCE(fa.text,'') AS answer, "
                    "fa.ai_score, fa.ai_comment FROM questions q "
                    "LEFT JOIN followup_answers fa ON fa.question_id=q.id "
                    "AND fa.session_id=? AND fa.owner_id=? "
                    "WHERE q.parent_id=? AND q.origin_session=? AND q.owner_id=? AND q.source='followup' "
                    "ORDER BY q.created_at, q.id",
                    (s["id"], owner_id, r["id"], s["id"], owner_id)).fetchall()
                for fu in fu_rows:
                    followups.append({
                        "id": fu["id"],
                        "question": (fu["question"] or "").replace("【AI追问】", "").strip(),
                        "answer": (fu["answer"] or "").strip(),
                        "ai_score": fu["ai_score"],
                        "ai_comment": fu["ai_comment"] or "",
                    })
            contexts.append({
                "id": r["id"], "type": r["type"], "question": r["question"] or "",
                "keypoints": [str(x) for x in kps if str(x).strip()],
                "reference_answer": (r["reference_answer"] or "").strip(),
                "answer": (r["answer_text"] or "").strip(),
                "followups": followups,
            })
        return contexts

    def _ai_eval_prompt(self, batch):
        payload = []
        for item in batch:
            fu = [{"id": x["id"], "question": x["question"][:300], "candidate_answer": x["answer"][:600]}
                  for x in item["followups"] if x["answer"]]
            payload.append({
                "id": item["id"],
                "question": item["question"][:600],
                "keypoints": item["keypoints"][:5],
                "reference_answer": item["reference_answer"][:500],
                "candidate_answer": item["answer"][:900],
                "followups": fu,
            })
        return (
            "你是云计算 / IT 运维岗位的资深面试评委。请仅依据题目评分要点、参考答案和候选人实际作答，"
            "对下面的真实面试回答做客观评分，不要参考候选人的自评。\n"
            "评分要求：\n"
            "1. 每题给 0-1 分，可保留两位小数；0.85 以上为优秀，0.6-0.84 为基本合格，0.6 以下为不合格。\n"
            "2. 重点看是否讲清背景、个人动作、结果与复盘；空泛、跑题、缺少事实细节要扣分。\n"
            "3. 候选人只要给出了具体背景、动作、结果中的部分内容，就应得到对应分数，不能一律给 0；"
            "只有答案为空、无法理解或完全跑题时才给 0。\n"
            "4. 每条追问单独给 0-1 分；没有作答的追问不要编造，按缺失处理。\n"
            "5. comment 用 40-100 字指出具体亮点和缺口，不要空话；overall 用 80-150 字具体总结本轮表现，"
            "不要照抄下面示例里的占位文字。\n"
            "6. 必须原样使用输入里的 id，不要新增、遗漏或改写下标。\n"
            "只返回一个合法 JSON 对象，不要 markdown，不要解释：\n"
            '{"overall":"本轮具体表现总结","items":[{"id":"原题id","score":0.75,"comment":"亮点与缺口","followups":[{"id":"追问id","score":0.6,"comment":"追问表现"}]}]}\n'
            "待评分数据：\n" + json.dumps({"items": payload}, ensure_ascii=False)
        )

    def _clean_overall(self, text, scored, average):
        text = (text or "").strip()
        bad = {"本轮总体评价", "总体评价", "本轮表现", "无", "暂无", "N/A"}
        if len(text) < 10 or text in bad:
            avg = "—" if average is None else "%.0f" % (float(average) * 100)
            return "AI 已完成 %d 道简答题评分，平均 %s 分；具体亮点与缺口见下方逐题评语。" % (scored, avg)
        return text[:600]

    def _counted_value(self, row):
        """真实模拟只把 AI / 标准答案判分计入总分，自评永远不参与计算。"""
        try:
            scored_by = row["scored_by"] or ""
        except (KeyError, TypeError):
            scored_by = ""
        if scored_by == "ai":
            try:
                return float(row["ai_score"] if row["ai_score"] is not None else row["score"] or 0)
            except (KeyError, TypeError, ValueError):
                return 0.0
        if scored_by == "auto":
            try:
                return float(row["score"] or 0)
            except (KeyError, TypeError, ValueError):
                return 0.0
        return 0.0

    def _session_score(self, conn, s):
        rows = conn.execute("SELECT score, ai_score, scored_by FROM answers WHERE session_id=?", (s["id"],)).fetchall()
        if s["mode"] == "real":
            total = sum(self._counted_value(r) for r in rows)
        else:
            total = sum(float(r["score"] or 0) for r in rows)
        return round(total / s["total"] * 100) if s["total"] else 0

    def _sync_wrongbook(self, conn, s, answers):
        is_real = s["mode"] == "real"
        for qid, a in answers.items():
            scored_by = (a["scored_by"] or "") if "scored_by" in a.keys() else ""
            if is_real and scored_by not in ("ai", "auto"):
                # 自评不能决定错题进出；等 AI / 标准答案给出结果后再同步。
                continue
            if a["correct"]:
                conn.execute("DELETE FROM wrongbook WHERE client=? AND question_id=?", (s["client"], qid))
            else:
                # 游客也写入错题快照；登录时由 AuthController 归并到账号。
                conn.execute(
                    "INSERT INTO wrongbook(client,question_id,created_at,last_picked,last_text,"
                    "last_correct,last_at,wrong_count) VALUES(?,?,?,?,?,?,?,1) "
                    "ON CONFLICT(client,question_id) DO UPDATE SET "
                    "last_picked=excluded.last_picked,last_text=excluded.last_text,"
                    "last_correct=excluded.last_correct,last_at=excluded.last_at,"
                    "wrong_count=wrongbook.wrong_count+1",
                    (s["client"], qid, now_iso(), a["picked"] or "[]", a["text"] or "",
                     0, a["answered_at"] or now_iso()))

    def _assess_real_session(self, conn, s):
        """真实模拟结束后：客观题自动判分，简答题与追问由 AI 客观评分。"""
        owner_id = owner_of_client(s["client"])
        contexts = self._real_eval_context(conn, s)

        # 客观题先按标准答案落分，并标记来源。
        for item in contexts:
            if item["type"] == "k":
                continue
            row = conn.execute(
                "SELECT correct, score FROM answers WHERE session_id=? AND question_id=?",
                (s["id"], item["id"])).fetchone()
            if row:
                sc = float(row["score"] or 0)
                conn.execute(
                    "UPDATE answers SET ai_score=?, ai_comment=?, scored_by='auto' "
                    "WHERE session_id=? AND question_id=?",
                    (sc, "客观题按标准答案自动判分。", s["id"], item["id"]))

        subjective = [x for x in contexts if x["type"] == "k" and x["answer"]]
        answered_fu = sum(1 for x in contexts for f in x["followups"] if f["answer"])
        base_summary = {
            "total": len(contexts), "subjective": len(subjective),
            "followup_total": sum(len(x["followups"]) for x in contexts),
            "followup_answered": answered_fu,
        }
        if not subjective:
            row = conn.execute("SELECT AVG(score) AS avg FROM answers WHERE session_id=?", (s["id"],)).fetchone()
            base_summary.update({"status": "auto", "model": "", "scored": 0,
                                 "average": round(float(row["avg"] or 0), 2),
                                 "overall": "本轮均为客观题，已按标准答案自动判分。",
                                 "message": "本轮没有需要 AI 评分的主观题。"})
            return base_summary

        cfg = self._ai_config_for(conn, owner_id)
        if not cfg:
            base_summary.update({"status": "fallback", "model": "", "scored": 0,
                                 "average": None, "overall": "",
                                 "message": "未配置 AI，主观题不参与总分，自评仅供参考；请配置 AI 后重新评分。"})
            return base_summary

        batch_size = 8
        answers = []
        overall_parts = []
        free_service = is_free_pollinations(cfg["base_url"])
        try:
            for start in range(0, len(subjective), batch_size):
                batch = subjective[start:start + batch_size]
                attempts = 0
                while True:
                    try:
                        reply = call_ai_chat(
                            cfg["base_url"], cfg["api_key"], cfg["model"],
                            [{"role": "system", "content": "你只输出合法 JSON，不添加任何额外文字。"},
                             {"role": "user", "content": self._ai_eval_prompt(batch)}],
                            max_tokens=min(6000, 1200 + 260 * len(batch)), temperature=0.1, timeout=180)
                        break
                    except ApiError as exc:
                        msg = str(exc)
                        if free_service and attempts < 2 and ("402" in msg or "429" in msg or "FREE_LIMIT" in msg):
                            attempts += 1
                            time.sleep(free_limit_wait(msg) + 2)
                            continue
                        raise
                parsed = parse_ai_assessment(reply)
                if not parsed or len(parsed["items"]) != len(batch):
                    raise ApiError("AI 评分结果不完整，请稍后重试")
                by_id = {x["id"]: x for x in batch}
                result_ids = [x["id"] for x in parsed["items"] if x["id"] in by_id]
                if len(result_ids) != len(batch) or set(result_ids) != set(by_id):
                    raise ApiError("AI 评分结果缺少题目，请稍后重试")
                if parsed.get("overall") and parsed["overall"] not in overall_parts \
                        and parsed["overall"] not in ("本轮总体评价", "总体评价", "本轮表现"):
                    overall_parts.append(parsed["overall"])
                answers.append((parsed, by_id))
        except ApiError as exc:
            base_summary.update({"status": "fallback", "model": cfg["model"], "scored": 0,
                                 "average": None, "overall": "",
                                 "message": "AI 评分失败，主观题不参与总分，自评仅供参考：%s" % str(exc)[:180]})
            return base_summary

        ai_scored = 0
        fu_scored = 0
        for parsed, by_id in answers:
            for result in parsed["items"]:
                qid = result["id"]
                item = by_id[qid]
                score = float(result["score"])
                correct = 1 if score >= 0.6 else 0
                conn.execute(
                    "UPDATE answers SET score=?, correct=?, ai_score=?, ai_comment=?, scored_by='ai' "
                    "WHERE session_id=? AND question_id=?",
                    (score, correct, score, result["comment"], s["id"], qid))
                ai_scored += 1
                fu_results = {x["id"]: x for x in result["followups"]}
                for fu in item["followups"]:
                    if not fu["answer"]:
                        continue
                    fr = fu_results.get(fu["id"])
                    if fr:
                        conn.execute(
                            "UPDATE followup_answers SET ai_score=?, ai_comment=? "
                            "WHERE session_id=? AND question_id=?",
                            (float(fr["score"]), fr["comment"], s["id"], fu["id"]))
                        fu_scored += 1

        row = conn.execute("SELECT AVG(score) AS avg FROM answers WHERE session_id=? AND scored_by='ai'",
                           (s["id"],)).fetchone()
        avg = round(float(row["avg"] or 0), 2)
        overall = self._clean_overall("；".join(overall_parts), ai_scored, avg)
        base_summary.update({
            "status": "ok", "model": cfg["model"], "scored": ai_scored,
            "average": avg,
            "overall": overall,
            "message": "已由 AI 对简答题与追问做客观评分，自评仅作对照，不计入总分。",
            "followup_scored": fu_scored,
        })
        return base_summary

    def finish_session(self, sid, client):
        conn = connect()
        try:
            s = conn.execute("SELECT * FROM sessions WHERE id=? AND client=?", (sid, client)).fetchone()
            if not s:
                raise ApiError("会话不存在", 404)
            if s["finished_ts"] is not None:
                return self.send_json({"ok": True, "data": self._build_report(conn, s)})

            answers = {r["question_id"]: r for r in conn.execute("SELECT * FROM answers WHERE session_id=?", (sid,))}
            if len(answers) < s["total"]:
                raise ApiError("还有 %d 题未作答，不能结束" % (s["total"] - len(answers)))

            # 真实模拟：客观题按标准答案，简答题与追问交给 AI 客观评分；自评只保留作对照。
            ai_summary = {}
            if s["mode"] == "real":
                ai_summary = self._assess_real_session(conn, s)
                answers = {r["question_id"]: r for r in conn.execute(
                    "SELECT * FROM answers WHERE session_id=?", (sid,))}

            # 只有最终确认提交后，才把本轮的错题写入错题本；自评结果不参与错题进出。
            self._sync_wrongbook(conn, s, answers)

            used = max(0, int(round(time.time() - (s["started_ts"] or time.time()))))
            pct = self._session_score(conn, s)
            conn.execute(
                "UPDATE sessions SET finished_at=?, finished_ts=?, score=?, used_sec=?, ai_summary=? WHERE id=?",
                (now_iso(), time.time(), pct, used,
                 json.dumps(ai_summary, ensure_ascii=False) if ai_summary else "", sid))
            conn.commit()
            self.send_json({"ok": True, "data": self._build_report(conn, conn.execute("SELECT * FROM sessions WHERE id=?", (sid,)).fetchone())})
        finally:
            conn.close()

    def rescore_session(self, sid, client):
        """对已完成的历史真实模拟重新跑一遍 AI 评分，用于修复旧报告没有 AI 结果的问题。"""
        conn = connect()
        try:
            s = conn.execute("SELECT * FROM sessions WHERE id=? AND client=?", (sid, client)).fetchone()
            if not s:
                raise ApiError("会话不存在", 404)
            if s["finished_ts"] is None:
                raise ApiError("会话尚未结束，不能重新评分")
            if s["mode"] != "real":
                raise ApiError("只有真实模拟支持 AI 重新评分")
            ai_summary = self._assess_real_session(conn, s)
            answers = {r["question_id"]: r for r in conn.execute(
                "SELECT * FROM answers WHERE session_id=?", (sid,))}
            self._sync_wrongbook(conn, s, answers)
            pct = self._session_score(conn, s)
            conn.execute(
                "UPDATE sessions SET score=?, ai_summary=? WHERE id=?",
                (pct, json.dumps(ai_summary, ensure_ascii=False), sid))
            conn.commit()
            self.send_json({"ok": True, "data": self._build_report(conn, conn.execute(
                "SELECT * FROM sessions WHERE id=?", (sid,)).fetchone())})
        finally:
            conn.close()

    def _build_report(self, conn, s):
        owner_id = owner_of_client(s["client"])
        rows = conn.execute(
            "SELECT q.*, i.ord, a.picked, a.self_assessment, a.text AS answer_text, "
            "a.correct, a.score, a.ai_score, a.ai_comment, a.scored_by FROM session_items i "
            "JOIN questions q ON i.question_id=q.id LEFT JOIN answers a ON a.session_id=i.session_id AND a.question_id=q.id "
            "WHERE i.session_id=? AND " + visible_question_sql("q", owner_id) +
            " ORDER BY i.ord", (s["id"],)).fetchall()
        by_mod = {}
        missed = []
        items = []
        is_real = s["mode"] == "real"
        for r in rows:
            mod = r["module"]
            d = by_mod.setdefault(mod, {"module": mod, "total": 0, "correct": 0, "score": 0.0})
            d["total"] += 1
            scored_by = r["scored_by"] or ""
            counted = (not is_real) or scored_by in ("ai", "auto")
            counted_score = self._counted_value(r) if is_real else float(r["score"] or 0)
            display_score = float(r["score"] or 0)
            if counted:
                d["score"] += counted_score
                if r["correct"]:
                    d["correct"] += 1
            kps = json.loads(r["keypoints"] or "[]")
            if not isinstance(kps, list):
                kps = []
            followups = []
            if r["type"] == "k":
                fu_rows = conn.execute(
                    "SELECT q.id, q.question, COALESCE(fa.text,'') AS answer, "
                    "fa.ai_score, fa.ai_comment FROM questions q "
                    "LEFT JOIN followup_answers fa ON fa.question_id=q.id "
                    "AND fa.session_id=? AND fa.owner_id=? "
                    "WHERE q.parent_id=? AND q.origin_session=? AND q.owner_id=? AND q.source='followup' "
                    "ORDER BY q.created_at, q.id",
                    (s["id"], owner_id, r["id"], s["id"], owner_id)).fetchall()
                for fu in fu_rows:
                    followups.append({
                        "id": fu["id"],
                        "question": (fu["question"] or "").replace("【AI追问】", "").strip(),
                        "answer": (fu["answer"] or "").strip(),
                        "answered": bool((fu["answer"] or "").strip()),
                        "ai_score": fu["ai_score"],
                        "ai_comment": fu["ai_comment"] or "",
                    })
            item = {
                "id": r["id"], "module": mod, "type": r["type"], "question": r["question"],
                "options": json.loads(r["options"] or "[]"),
                "answer": parse_answer(json.loads(r["answer"] or "[]")),
                "explain": r["explain"] or "",
                "reference_answer": (r["reference_answer"] if "reference_answer" in r.keys() else "") or "",
                "keypoints": kps,
                "picked": json.loads(r["picked"] or "[]") if r["picked"] else [],
                "text": (r["answer_text"] or "").strip(),
                "self_assessment": r["self_assessment"],
                "correct": bool(r["correct"]),
                "score": display_score,
                "counted": counted,
                "counted_score": counted_score,
                "ai_score": (float(r["ai_score"]) if r["ai_score"] is not None else None),
                "ai_comment": r["ai_comment"] or "",
                "scored_by": scored_by,
                "followups": followups,
            }
            items.append(item)
            if not counted or not r["correct"]:
                missed.append(item)
        modules = {m["id"]: m["name"] for m in load_modules(conn)}
        by_module = []
        for k, d in by_mod.items():
            d["name"] = modules.get(k, k)
            d["score"] = round(d["score"], 2)
            d["accuracy"] = round(d["score"] / d["total"] * 100) if d["total"] else 0
            by_module.append(d)
        weak = [d["name"] for d in by_module if d["accuracy"] < 60]
        names = {m["id"]: m for m in load_modules(conn)}
        tips = []
        for wid in [d["module"] for d in by_module if d["accuracy"] < 60]:
            if wid in names:
                for t in names[wid]["notes"][:2]:
                    tips.append({"module": names[wid]["name"], "tip": t})
        try:
            ai_eval = json.loads(s["ai_summary"] or "{}")
        except (TypeError, ValueError):
            ai_eval = {}
        return {
            "session": {"id": s["id"], "mode": s["mode"], "module": s["module"], "level": s["level"],
                        "total": s["total"], "score": s["score"], "used": s["used_sec"], "finished_at": s["finished_at"]},
            "by_module": by_module, "missed": missed, "items": items,
            "summary": {"total": len(items),
                        "correct": sum(1 for x in items if x["counted"] and x["correct"]),
                        "wrong": sum(1 for x in items if x["counted"] and not x["correct"]),
                        "graded": sum(1 for x in items if x["counted"]),
                        "pending": sum(1 for x in items if not x["counted"])},
            "ai_evaluation": ai_eval,
            "advice": {"weak": weak, "tips": tips},
            "modules": modules,
        }

    def list_sessions(self, client):
        conn = connect()
        try:
            rows = conn.execute(
                "SELECT * FROM sessions WHERE client=? AND finished_ts IS NOT NULL ORDER BY finished_ts DESC LIMIT 100",
                (client,)).fetchall()
            modules = {m["id"]: m["name"] for m in load_modules(conn)}
            items = []
            for s in rows:
                mods = [r["module"] for r in conn.execute(
                    "SELECT DISTINCT q.module FROM session_items i JOIN questions q ON i.question_id=q.id "
                    "WHERE i.session_id=? AND " + visible_question_sql("q", owner_of_client(client)),
                    (s["id"],))]
                pending_count = 0
                if s["mode"] == "real":
                    pending_count = conn.execute(
                        "SELECT COUNT(*) FROM answers WHERE session_id=? "
                        "AND COALESCE(scored_by,'') NOT IN ('ai','auto')", (s["id"],)).fetchone()[0]
                items.append({
                    "id": s["id"], "mode": s["mode"], "module": s["module"],
                    "modules": [modules.get(x, x) for x in mods],
                    "score": s["score"], "total": s["total"], "used": s["used_sec"],
                    "finished_at": s["finished_at"], "started_at": s["started_at"],
                    "needs_rescore": bool(pending_count),
                    "pending_count": pending_count,
                })
            self.send_json({"ok": True, "data": {"count": len(items), "items": items}})
        finally:
            conn.close()

    def get_report(self, sid, client):
        conn = connect()
        try:
            s = conn.execute("SELECT * FROM sessions WHERE id=? AND client=?", (sid, client)).fetchone()
            if not s:
                raise ApiError("记录不存在或不属于当前账号", 404)
            if s["finished_ts"] is None:
                raise ApiError("该会话尚未结束")
            self.send_json({"ok": True, "data": self._build_report(conn, s)})
        finally:
            conn.close()
