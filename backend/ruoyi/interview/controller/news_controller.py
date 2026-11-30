#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""若依式 Controller：news_controller。"""
from backend.ruoyi.common.api import *  # noqa: F401,F403


class NewsController:


    def get_news(self, query):
        date = (query.get("date") or [""])[0].strip()
        month = (query.get("month") or [""])[0].strip()
        recent = (query.get("recent") or [""])[0].strip()
        before = (query.get("before") or [""])[0].strip()
        conn = connect()
        try:
            if date:
                if not re.match(r"^\d{4}-\d{2}-\d{2}$", date):
                    raise ApiError("日期格式应为 YYYY-MM-DD")
                try:
                    datetime.strptime(date, "%Y-%m-%d")
                except ValueError:
                    raise ApiError("日期不是有效日期")
                rows = conn.execute(
                    "SELECT * FROM news WHERE date=? ORDER BY published_at DESC, id ASC", (date,)
                ).fetchall()
                items = [row_to_news(r) for r in rows]
                return self.send_json({"ok": True, "data": {
                    "date": date, "count": len(items), "items": items,
                }})
            if recent:
                try:
                    n = int(recent)
                except ValueError:
                    raise ApiError("recent 应为 1–31 的整数")
                if n < 1 or n > 31:
                    raise ApiError("recent 应为 1–31 的整数")
                if before:
                    if not re.match(r"^\d{4}-\d{2}-\d{2}$", before):
                        raise ApiError("before 日期格式应为 YYYY-MM-DD")
                    try:
                        end_day = datetime.strptime(before, "%Y-%m-%d").date()
                    except ValueError:
                        raise ApiError("before 不是有效日期")
                else:
                    end_day = datetime.now(LOCAL_TZ).date()
                dates = [(end_day - timedelta(days=i)).strftime("%Y-%m-%d") for i in range(1, n + 1)]
                days = []
                total = 0
                for ds in dates:
                    cnt = conn.execute("SELECT COUNT(*) FROM news WHERE date=?", (ds,)).fetchone()[0]
                    total += cnt
                    top = conn.execute(
                        "SELECT title, category, published_at FROM news WHERE date=? "
                        "ORDER BY published_at DESC, id ASC LIMIT 1", (ds,)
                    ).fetchone()
                    days.append({
                        "date": ds, "count": cnt,
                        "preview": top["title"] if top else "",
                        "category": top["category"] if top else "",
                    })
                return self.send_json({"ok": True, "data": {
                    "recent": n, "before": before or end_day.strftime("%Y-%m-%d"),
                    "start_date": dates[-1], "end_date": dates[0],
                    "days": days, "total": total,
                }})
            if month:
                if not re.match(r"^\d{4}-\d{2}$", month):
                    raise ApiError("月份格式应为 YYYY-MM")
                try:
                    datetime.strptime(month + "-01", "%Y-%m-%d")
                except ValueError:
                    raise ApiError("月份不是有效月份")
                rows = conn.execute(
                    "SELECT date, COUNT(*) n FROM news WHERE substr(date,1,7)=? GROUP BY date ORDER BY date",
                    (month,),
                ).fetchall()
                days = [{"date": r["date"], "count": r["n"]} for r in rows]
                return self.send_json({"ok": True, "data": {
                    "month": month, "days": days, "total": sum(d["count"] for d in days),
                }})
            latest = conn.execute("SELECT MAX(date) FROM news").fetchone()[0]
            today = news_today()
            # 每次打开新闻页都尝试刷新；refresh_news 内部按 30 分钟窗口节流，
            # 因此同一天也会每半小时重新抓取一次，而不是等日期变化才更新。
            try:
                refresh_news(conn)
                latest = conn.execute("SELECT MAX(date) FROM news").fetchone()[0]
            except Exception:  # noqa: BLE001
                pass
            latest = latest or today
            rows = conn.execute(
                "SELECT * FROM news WHERE date=? ORDER BY published_at DESC, id ASC", (latest,)
            ).fetchall()
            items = [row_to_news(r) for r in rows]
            return self.send_json({"ok": True, "data": {
                "today": today, "latest_date": latest, "count": len(items),
                "items": items, "stale": latest != today,
            }})
        finally:
            conn.close()

    def news_refresh(self):
        conn = connect()
        try:
            result = refresh_news(conn, force=True)
            result["items"] = conn.execute("SELECT COUNT(*) FROM news WHERE date=?", (result["date"],)).fetchone()[0]
            self.send_json({"ok": True, "data": result})
        finally:
            conn.close()
