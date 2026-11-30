#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""AI 新闻抓取、归档与种子导入（service 层）。"""
import hashlib
import json
import os
import re
import threading
import time
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from html import unescape
from urllib.request import Request, urlopen

from backend.ruoyi.common.constants import NEWS_SEED_PATH
from backend.ruoyi.common.utils import now_iso

LOCAL_TZ = timezone(timedelta(hours=8))
NEWS_REFRESH_STATE = {"ts": 0.0, "result": None}
NEWS_FEEDS = [
    ("量子位", "https://www.qbitai.com/feed", False),
    ("TechCrunch", "https://techcrunch.com/category/artificial-intelligence/feed/", True),
    ("OpenAI", "https://openai.com/news/rss.xml", False),
]
NEWS_MAX_PER_DAY = 12
NEWS_AI_WORDS = (
    "ai", "人工智能", "大模型", "模型", "智能体", "agent", "机器人", "具身",
    "算力", "芯片", "gpu", "推理", "生成式", "机器学习", "深度学习", "多模态",
)


def news_today():
    return datetime.now(LOCAL_TZ).strftime("%Y-%m-%d")


def seed_news(conn):
    if not os.path.exists(NEWS_SEED_PATH):
        return
    try:
        with open(NEWS_SEED_PATH, "r", encoding="utf-8") as f:
            items = json.load(f).get("items", [])
    except Exception as e:  # noqa: BLE001
        print(f"[news] 新闻种子读取失败：{e}")
        return
    added = 0
    for item in items:
        cur = conn.execute(
            "INSERT OR IGNORE INTO news(id,date,published_at,title,summary,source,url,category,fetched_at) "
            "VALUES(?,?,?,?,?,?,?,?,?)",
            (
                item.get("id") or ("n" + hashlib.sha1((item.get("url") or item.get("title", "")).encode("utf-8")).hexdigest()[:12]),
                item["date"], item.get("published_at") or item["date"], item["title"],
                item.get("summary", ""), item.get("source", ""), item.get("url", ""),
                item.get("category", "AI 动态"), now_iso(),
            ),
        )
        added += 1 if cur.rowcount else 0
    conn.commit()
    if added:
        print(f"[news] 已导入新闻种子：{added} 条")


def row_to_news(row):
    return {
        "id": row["id"], "date": row["date"], "published_at": row["published_at"],
        "title": row["title"], "summary": row["summary"] or "",
        "source": row["source"] or "", "url": row["url"] or "",
        "category": row["category"] or "AI 动态",
    }


def clean_text(raw, limit=180):
    text = re.sub(r"<[^>]+>", " ", raw or "")
    text = unescape(text)
    text = re.sub(r"\s+", " ", text).strip()
    if len(text) > limit:
        text = text[:limit].rstrip("，。；;,. ") + "…"
    return text


def contains_ai_word(text):
    text = (text or "").lower()
    for w in NEWS_AI_WORDS:
        if w == "ai":
            if re.search(r"(?<![a-z])ai(?![a-z])", text):
                return True
        elif w in text:
            return True
    return False


def classify_news(title, summary):
    text = (title + " " + summary).lower()
    if any(k in text for k in ("融资", "ipo", "估值", "募资", "收购", "轮")):
        return "产业融资"
    if any(k in text for k in ("机器人", "具身", "人形", "机械臂")):
        return "具身智能"
    if any(k in text for k in ("芯片", "gpu", "算力", "工作站", "服务器", "数据中心")):
        return "硬件算力"
    if any(k in text for k in ("论文", "研究", "self-improvement", "基准", "评测")):
        return "研究论文"
    if any(k in text for k in ("安全", "治理", "监管", "对齐", "风险", "听证")):
        return "安全治理"
    if any(k in text for k in ("政策", "中试", "基地", "行动", "规划")):
        return "政策与落地"
    if any(k in text for k in ("发布", "推出", "模型", "gpt", "gemini", "claude")):
        return "模型发布"
    return "应用落地"


def parse_news_time(raw):
    if not raw:
        return None
    try:
        dt = parsedate_to_datetime(raw)
    except Exception:  # noqa: BLE001
        try:
            dt = datetime.fromisoformat(raw.replace("Z", "+00:00"))
        except Exception:  # noqa: BLE001
            return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=LOCAL_TZ)
    return dt.astimezone(LOCAL_TZ)


def fetch_ai_feed(source, url, filter_ai=False):
    req = Request(url, headers={"User-Agent": "Mozilla/5.0 (CloudInterview News) AppleWebKit/537.36"})
    raw = urlopen(req, timeout=7).read()
    root = ET.fromstring(raw)
    channel = root.find("channel") or root
    out = []
    for item in channel.findall("item"):
        title = clean_text(item.findtext("title", ""), 160)
        link = (item.findtext("link", "") or "").strip()
        desc = clean_text(item.findtext("description", ""), 220)
        pub = parse_news_time(item.findtext("pubDate", "") or item.findtext("{http://purl.org/dc/elements/1.1/}date", ""))
        if not title or not link or not pub:
            continue
        combined = (title + " " + desc).lower()
        if "零ai纯手搓" in combined or "gta6刷屏" in combined:
            continue
        if filter_ai and not contains_ai_word(title):
            continue
        out.append({
            "date": pub.strftime("%Y-%m-%d"),
            "published_at": pub.strftime("%Y-%m-%d %H:%M"),
            "title": title,
            "summary": desc,
            "source": source,
            "url": link,
            "category": classify_news(title, desc),
        })
    return out


def refresh_news(conn, force=False):
    """抓取当天 AI 新闻并写入 SQLite；只保留当天发布的内容。"""
    now = time.time()
    if not force and NEWS_REFRESH_STATE["result"] and now - NEWS_REFRESH_STATE["ts"] < 1800:
        return NEWS_REFRESH_STATE["result"]
    today = news_today()
    existing_titles = {
        re.sub(r"\W+", "", r["title"]).lower()
        for r in conn.execute("SELECT title FROM news WHERE date=?", (today,))
    }
    existing_count = conn.execute("SELECT COUNT(*) FROM news WHERE date=?", (today,)).fetchone()[0]
    remaining = max(0, NEWS_MAX_PER_DAY - existing_count)
    if remaining == 0:
        result = {"date": today, "added": 0, "fetched": 0, "errors": [], "full": True}
        NEWS_REFRESH_STATE["ts"], NEWS_REFRESH_STATE["result"] = now, result
        return result
    fetched, errors = [], []
    with ThreadPoolExecutor(max_workers=len(NEWS_FEEDS)) as pool:
        futures = {pool.submit(fetch_ai_feed, s, u, f): s for s, u, f in NEWS_FEEDS}
        for fut in as_completed(futures):
            source = futures[fut]
            try:
                fetched.extend(fut.result())
            except Exception as e:  # noqa: BLE001
                errors.append(f"{source}: {str(e)[:80]}")
    added, seen = 0, set(existing_titles)
    for item in sorted(fetched, key=lambda x: x["published_at"], reverse=True):
        if added >= remaining:
            break
        if item["date"] != today:
            continue
        key = re.sub(r"\W+", "", item["title"]).lower()
        if key in seen:
            continue
        seen.add(key)
        nid = "n" + hashlib.sha1((item["url"] or item["title"]).encode("utf-8")).hexdigest()[:14]
        cur = conn.execute(
            "INSERT OR IGNORE INTO news(id,date,published_at,title,summary,source,url,category,fetched_at) "
            "VALUES(?,?,?,?,?,?,?,?,?)",
            (nid, item["date"], item["published_at"], item["title"], item["summary"],
             item["source"], item["url"], item["category"], now_iso()),
        )
        added += 1 if cur.rowcount else 0
    conn.commit()
    result = {"date": today, "added": added, "fetched": len(fetched), "errors": errors}
    NEWS_REFRESH_STATE["ts"], NEWS_REFRESH_STATE["result"] = now, result
    return result


def start_news_scheduler(interval=1800):
    """后台常驻：每 30 分钟抓取一次当天 AI 新闻（守护线程，不阻塞服务启动）。"""
    def loop():
        from backend.ruoyi.framework.database import connect
        while True:
            conn = None
            try:
                conn = connect()
                result = refresh_news(conn)
                print("[news] 定时抓取：新增 %s 条，抓取 %s 条" % (
                    (result or {}).get("added", 0), (result or {}).get("fetched", 0)))
            except Exception as e:  # noqa: BLE001
                print("[news] 定时抓取失败：%s" % str(e)[:120])
            finally:
                if conn is not None:
                    conn.close()
            time.sleep(max(60, int(interval)))

    thread = threading.Thread(target=loop, name="news-scheduler", daemon=True)
    thread.start()
    return thread


