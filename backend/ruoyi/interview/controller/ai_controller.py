#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""若依式 Controller：ai_controller。"""
from backend.ruoyi.common.api import *  # noqa: F401,F403


class AIController:


    def _ai_row(self, user_id):
        conn = connect()
        try:
            return conn.execute("SELECT * FROM ai_settings WHERE user_id=?", (user_id,)).fetchone()
        finally:
            conn.close()

    def _resolve_ai_config(self, body):
        user_id = self.require_user()["id"]
        row = self._ai_row(user_id)
        saved_key = (row["api_key"] if row else "") or ""
        base_url = (body.get("base_url") or (row["base_url"] if row else "") or "").strip()
        model = (body.get("model") or (row["model"] if row else "") or "").strip()
        api_key = body.get("api_key")
        if not isinstance(api_key, str) or not api_key.strip():
            api_key = saved_key
        api_key = api_key.strip()
        if len(model) > 100:
            raise ApiError("模型名过长")
        if len(api_key) > 500:
            raise ApiError("API Key 过长")
        if not model:
            raise ApiError("请填写模型名称")
        base_url = normalize_ai_base(base_url)
        return {"user_id": user_id, "base_url": base_url, "api_key": api_key, "model": model}

    def get_ai_config(self):
        user_id = self.require_user()["id"]
        row = self._ai_row(user_id)
        data = {"configured": bool(row), "base_url": "", "model": "", "api_key_masked": "", "updated_at": ""}
        if row:
            data.update({
                "base_url": row["base_url"], "model": row["model"],
                "api_key_masked": mask_secret(row["api_key"]), "updated_at": row["updated_at"] or "",
            })
        self.send_json({"ok": True, "data": data})

    def save_ai_config(self):
        body = self.read_json()
        user_id = self.require_user()["id"]
        base_url = normalize_ai_base(body.get("base_url") or "")
        model = (body.get("model") or "").strip()
        if not model:
            raise ApiError("请填写模型名称")
        if len(model) > 100:
            raise ApiError("模型名过长")
        raw_key = body.get("api_key")
        api_key = raw_key.strip() if isinstance(raw_key, str) else ""
        if len(api_key) > 500:
            raise ApiError("API Key 过长")
        old = self._ai_row(user_id)
        if not api_key and old:
            api_key = old["api_key"] or ""
        conn = connect()
        try:
            conn.execute(
                "INSERT OR REPLACE INTO ai_settings(user_id,base_url,api_key,model,updated_at) VALUES(?,?,?,?,?)",
                (user_id, base_url, api_key, model, now_iso()),
            )
            conn.commit()
        finally:
            conn.close()
        self.send_json({"ok": True, "data": {
            "configured": True, "base_url": base_url, "model": model,
            "api_key_masked": mask_secret(api_key),
        }})

    def delete_ai_config(self):
        user_id = self.require_user()["id"]
        conn = connect()
        try:
            conn.execute("DELETE FROM ai_settings WHERE user_id=?", (user_id,))
            conn.commit()
        finally:
            conn.close()
        self.send_json({"ok": True, "data": {"configured": False}})

    def test_ai_config(self):
        body = self.read_json()
        cfg = self._resolve_ai_config(body)
        started = time.time()
        reply = call_ai_chat(
            cfg["base_url"], cfg["api_key"], cfg["model"],
            [{"role": "user", "content": "请只回复 OK，不要解释。"}],
            max_tokens=24, temperature=0, timeout=35)
        self.send_json({"ok": True, "data": {
            "model": cfg["model"], "latency_ms": int((time.time() - started) * 1000),
            "reply": reply[:200],
        }})

    def generate_ai_questions(self):
        body = self.read_json()
        cfg = self._resolve_ai_config(body)
        module = (body.get("module") or "").strip()
        if not module:
            raise ApiError("请先选择题库模块")
        try:
            level = int(body.get("level") or 1)
        except (TypeError, ValueError):
            raise ApiError("难度参数不正确")
        if level not in (0, 1, 2, 3):
            raise ApiError("难度只能是 1(初级)、2(中级)、3(高级)，0 表示混合")
        level_name = {0: "初、中、高混合", 1: "初级", 2: "中级", 3: "高级"}[level]
        try:
            count = int(body.get("count") or 3)
        except (TypeError, ValueError):
            raise ApiError("题量参数不正确")
        if count < 1 or count > 500:
            raise ApiError("题量需在 1-500 题之间")
        if module == "real" and count > 30:
            raise ApiError("真实模拟题量需在 1-30 题之间")
        real_style = str(body.get("style") or "").strip() == "interview"
        conn = connect()
        try:
            mods = {m["id"]: m for m in load_modules(conn)}
            if module not in mods:
                raise ApiError("模块不存在")
            module_name = mods[module]["name"]
            vis = visible_question_sql("", cfg["user_id"])
            existing = {re.sub(r"\s+", "", (r["question"] or "")).lower()
                        for r in conn.execute("SELECT question FROM questions WHERE " + vis)}
            existing_ids = {r["id"] for r in conn.execute("SELECT id FROM questions WHERE " + vis)}
        finally:
            conn.close()
        type_map = {"s": "s", "single": "s", "单选": "s", "m": "m", "multiple": "m", "多选": "m",
                    "k": "k", "short": "k", "简答": "k", "问答": "k"}
        free_service = is_free_pollinations(cfg["base_url"]) and not cfg.get("api_key")
        batch_size = 10 if free_service else 20
        if real_style:
            batch_size = min(batch_size, 10)
        # 500 题需要数十轮；按目标题量动态计算轮次上限，避免小批量任务被无谓放大。
        max_rounds = max(6, int((count + batch_size - 1) / batch_size) + 8)
        max_rounds = min(max_rounds, 60)
        drafts = []
        skipped = 0
        rounds = 0
        while len(drafts) < count and rounds < max_rounds:
            rounds += 1
            ask = min(batch_size, count - len(drafts))
            avoid = [d["question"] for d in drafts][-10:]
            avoid_block = ""
            if avoid:
                avoid_block = "\n8. 以下题干已生成，必须避免重复，也不要换词后重复同一考点：\n" + "\n".join("- " + q for q in avoid)
            if real_style:
                prompt = """你是一场真实技术面试的面试官，正在面云计算 / IT 运维岗位。
请针对模块「%s」生成 %d 道%s难度、面试官最常问且贴近真实工作场景的开放式面试题，全部为简答题(k)。
要求：
1. 以面试官口吻提问，像真人现场发问，可以包含“请介绍”“如果遇到”“你会怎么处理”“举个例子”等表达。
2. 题目必须能考察真实能力与经验，覆盖项目经历、故障处理、方案设计、协作沟通、复盘改进等维度。
3. 不要出成选择题或知识填空；不要出现选项。
4. 每题 options 为空，answer 为空，keypoints 为 3-5 条评分观察点；reference_answer 为 120-220 字、可直接朗读的完整参考答案，必须用第一人称讲清背景、做法、结果与复盘，不能只罗列要点。
5. explain 为 40-100 字的面试官考察意图。
6. 每题题干以「【%s】」开头；不同题目之间不要语义重复。每题必须带 level 字段(1初级/2中级/3高级)；混合难度时按由易到难分布。
7. 只返回 JSON 数组，不要 markdown 代码块，不要任何解释。格式：
[{"type":"k","level":1,"question":"【%s】请介绍一次你处理过的线上故障，你当时承担什么角色？","keypoints":["故障现象与影响范围","个人职责与关键动作","恢复结果与复盘沉淀"],"reference_answer":"那次故障发生在一次版本发布后，监控告警显示核心接口 5xx 比例快速上升。我作为当班负责人，先确认影响范围，再回滚最近变更并保留现场日志，随后和研发一起定位到连接池配置错误。恢复后我补齐了发布前检查项和演练脚本，并把告警阈值调到更敏感的区间。","explain":"考察真实排障经验与责任边界"}]%s
""" % (module_name, ask, level_name, module_name, module_name, avoid_block)
            else:
                prompt = """你是云计算、IT 运维与软件开发领域的资深面试官和题库作者。
请为模块「%s」生成 %d 道%s难度的面试题，题型混合单选(s)、多选(m)、简答(k)。
要求：
1. 题干必须紧密结合该模块的真实面试考点，中文表达；不同题目之间不要语义重复。
2. 单选题 options 为 4 个选项，answer 为正确答案下标数组（从 0 开始，只有 1 个）。
3. 多选题 options 为 4 个选项，answer 为至少 2 个正确下标。
4. 简答题 options 为空，answer 为空，keypoints 为 3-5 条参考要点。
5. explain 为 40-100 字的答案解析。
6. 每题题干以「【%s】」开头。
7. 只返回 JSON 数组，不要 markdown 代码块，不要任何解释。格式：
[{"type":"s","question":"【%s】题干","options":["选项A","选项B","选项C","选项D"],"answer":[0],"explain":"解析"},{"type":"k","question":"【%s】题干","keypoints":["要点1","要点2"],"explain":"解析"}]%s
""" % (module_name, ask, level_name, module_name, module_name, module_name, avoid_block)
            attempts = 0
            while True:
                try:
                    text = call_ai_chat(
                        cfg["base_url"], cfg["api_key"], cfg["model"],
                        [{"role": "system", "content": "你只输出合法 JSON，不添加任何额外文字，必须保证数组完整闭合。"},
                         {"role": "user", "content": prompt}],
                        max_tokens=min(8000, 1200 + ask * 350), temperature=0.45, timeout=180)
                    raw_items = parse_ai_payload(text)
                    break
                except ApiError as e:
                    message = str(e)
                    if "FREE_LIMIT" in message and attempts < 1:
                        attempts += 1
                        time.sleep(free_limit_wait(message) + 2)
                        continue
                    raise
            if not isinstance(raw_items, list):
                raise ApiError("AI 返回题目格式不正确")
            for raw in raw_items:
                if len(drafts) >= count:
                    break
                if not isinstance(raw, dict):
                    skipped += 1
                    continue
                try:
                    qtype = type_map.get(str(raw.get("type") or "").strip().lower()) or type_map.get(str(raw.get("type") or "").strip())
                    if qtype not in ("s", "m", "k"):
                        raise ValueError("题型不支持")
                    question = str(raw.get("question") or "").strip()
                    if not question:
                        raise ValueError("题干为空")
                    if not question.startswith("【"):
                        question = "【%s】%s" % (module_name, question)
                    raw_options = raw.get("options") or []
                    if isinstance(raw_options, dict):
                        raw_options = [raw_options[k] for k in sorted(raw_options)]
                    options = [re.sub(r"^[A-Fa-f][\.\、\):：]\s*", "", str(o).strip()) for o in raw_options] if qtype in ("s", "m") else []
                    options = [o for o in options if o]
                    keypoints = raw.get("keypoints") or []
                    if isinstance(keypoints, str):
                        keypoints = [x.strip() for x in re.split(r"[；;\n]", keypoints) if x.strip()]
                    keypoints = [str(x).strip() for x in keypoints if str(x).strip()]
                    explain = str(raw.get("explain") or "").strip()
                    reference_answer = str(raw.get("reference_answer") or "").strip() if qtype == "k" else ""
                    answer = normalize_ai_answer(raw.get("answer")) if qtype in ("s", "m") else []
                    draft_id = "ai-u%d-%s" % (cfg["user_id"], uuid.uuid4().hex[:8])
                    while draft_id in existing_ids:
                        draft_id = "ai-u%d-%s" % (cfg["user_id"], uuid.uuid4().hex[:8])
                    q_level = level
                    if not q_level:
                        try:
                            q_level = int(raw.get("level") or 2)
                        except (TypeError, ValueError):
                            q_level = 2
                        q_level = q_level if q_level in (1, 2, 3) else 2
                    q = {
                        "id": draft_id, "module": module, "level": q_level, "type": qtype,
                        "question": question, "options": options, "answer": answer,
                        "keypoints": keypoints, "explain": explain,
                        "reference_answer": reference_answer,
                    }
                    data = self._validate_question(q)
                    norm = re.sub(r"\s+", "", data["question"]).lower()
                    if norm in existing:
                        skipped += 1
                        continue
                    existing.add(norm)
                    existing_ids.add(draft_id)
                    drafts.append(data)
                except Exception:
                    skipped += 1
            if len(drafts) < count and free_service:
                time.sleep(47)
        if not drafts:
            raise ApiError("AI 没有生成可用题目（可能格式不符或与题库重复），请重试或换一个模型")
        self.send_json({"ok": True, "data": {
            "drafts": drafts, "skipped": skipped, "model": cfg["model"],
            "requested": count, "generated": len(drafts),
        }})

    def ai_followup(self):
        """真实模拟面试：根据当前问题和候选人的回答，生成一句面试官追问。"""
        body = self.read_json()
        cfg = self._resolve_ai_config(body)
        user_id = int(cfg["user_id"])
        question = str(body.get("question") or "").strip()[:1200]
        answer = str(body.get("answer") or "").strip()[:3000]
        module = str(body.get("module") or "").strip()[:40]
        resume = str(body.get("resume") or "").strip()[:1600]
        parent_id = str(body.get("parent_id") or "").strip()[:64]
        session_id = str(body.get("session_id") or "").strip()[:80]
        try:
            limit = min(20, max(1, int(body.get("limit") or 5)))
        except (TypeError, ValueError):
            limit = 5
        if not question:
            raise ApiError("缺少当前面试题")
        if not answer:
            answer = "候选人尚未作答"
        parent = None
        prior_text = []
        conn = connect()
        try:
            if parent_id:
                parent = conn.execute(
                    "SELECT * FROM questions q WHERE q.id=? AND " +
                    visible_question_sql("q", user_id), (parent_id,)).fetchone()
                if not parent:
                    raise ApiError("原题不存在或无权追问", 404)
                current = conn.execute(
                    "SELECT COUNT(*) FROM questions WHERE parent_id=? AND owner_id=? AND origin_session=?",
                    (parent_id, user_id, session_id)).fetchone()[0]
                if current >= limit:
                    raise ApiError("本题已达到追问上限（%d 条），可调高上限或结束本题" % limit, 409)
                prior_text = [
                    re.sub(r"^【AI追问】\s*", "", str(r["question"] or "")).strip()
                    for r in conn.execute(
                        "SELECT question FROM questions WHERE parent_id=? AND owner_id=? AND origin_session=? "
                        "ORDER BY created_at, id", (parent_id, user_id, session_id)).fetchall()
                ][-10:]
        finally:
            conn.close()
        prior_hint = ""
        if prior_text:
            prior_hint = ("本题本轮已经问过以下追问，不要重复，必须换一个新的切入点：\n" +
                          "\n".join("- " + x for x in prior_text))
        prompt = """你是一场真实技术面试的面试官，岗位方向是云计算 / IT 运维。
当前问题：%s
候选人回答：%s
%s
%s
%s
请只输出一句自然的面试官追问，要求：
1. 紧扣候选人的回答，追问细节、数据、取舍或复盘，不要重复原问题。
2. 像真人现场提问，不超过 80 个汉字，语气专业、不说教。
3. 不要给评分、不要给建议、不要输出 JSON 或引号。""" % (
            question, answer,
            ("所属方向：" + module) if module else "",
            ("候选人简历摘要（追问可结合简历中的项目与技术栈）：\n" + resume) if resume else "",
            prior_hint)
        try:
            reply = call_ai_chat(
                cfg["base_url"], cfg["api_key"], cfg["model"],
                [{"role": "system", "content": "你是一名经验丰富、提问犀利但尊重候选人的技术面试官。"},
                 {"role": "user", "content": prompt}],
                max_tokens=300, temperature=0.6, timeout=90)
        except ApiError as exc:
            msg = str(exc)
            if "HTTP 402" in msg or "HTTP 429" in msg or "FREE_LIMIT" in msg:
                raise ApiError("AI 免费接口有冷却限制（约 45 秒 1 次），请稍后再追问", 429)
            raise
        text = re.sub(r"[`*#]", "", str(reply or "")).strip().strip('"“”')
        if not text:
            raise ApiError("AI 没有返回追问内容，请重试")
        text = text[:240]
        norm = lambda s: re.sub(r"\s+", "", str(s or ""))
        if any(norm(text) == norm(p) for p in prior_text):
            raise ApiError("面试官重复了上一条追问，请再点一次换一个角度", 409)
        followup_id = ""
        if parent:
            followup_id = "fu-u%d-%s" % (user_id, uuid.uuid4().hex[:8])
            ts = now_iso()
            conn = connect()
            try:
                conn.execute(
                    "INSERT INTO questions(id,module,level,type,question,options,answer,keypoints,explain,"
                    "owner_id,source,parent_id,origin_session,created_at,updated_at) "
                    "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    (followup_id, parent["module"], int(parent["level"] or 2), "k",
                     "【AI追问】" + text, "[]", "[]", "[]",
                     "AI 现场追问，关联原题 %s" % parent_id,
                     user_id, "followup", parent_id, session_id, ts, ts))
                conn.commit()
            finally:
                conn.close()
        self.send_json({"ok": True, "data": {
            "followup": text, "id": followup_id, "parent_id": parent_id,
            "limit": limit,
        }})
