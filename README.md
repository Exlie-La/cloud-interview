# 云运维面试舱 · 前后端版（cloud-interview）

一个面向云计算 / 运维岗的模拟面试练习系统：题库练习、整场模拟面试、错题本、速查手册、行业新闻、简历上传与 AI 出题。本仓库是**只保留前端 + 后端**的精简版，去掉了桌面客户端外壳与 PostgreSQL，双击脚本即可在 Windows 上跑起来。

- 前端：纯静态 HTML / CSS / JS，默认 http://127.0.0.1:5173
- 后端：Python 标准库 HTTP 服务（若依式分层），默认 http://127.0.0.1:8787
- 数据库：SQLite（`data/interview.db`），可选切 PostgreSQL
- 运行时：仓库自带 Python 3.12.8（`runtime/python/`），**目标机器不需要装 Python**

## 快速开始

```powershell
git clone https://github.com/Exlie-La/cloud-interview.git
cd cloud-interview
```

三种启动方式，任选一种：

1. **一键**：双击 `start-all.bat`（先后端、再前端，最后自动打开浏览器）
2. **分开**：先双击 `start-backend.bat`，再双击 `start-frontend.bat`（顺序不能反）
3. **命令行**

   ```powershell
   .\runtime\python\python.exe backend\server.py
   .\runtime\python\python.exe frontend_server.py 5173 frontend
   ```

访问 http://127.0.0.1:5173/login.html 。停止：双击 `stop.bat` 或在启动窗口按 `Ctrl+C`。

### 默认账号

| 账号 | 口令 | 角色 |
| --- | --- | --- |
| `admin` | `admin123` | 管理员 |

> 这是仓库为方便演示附带的默认库口令，**仅用于本地体验**。真实使用请在「账号设置」里改掉，或自己重建空库（见下文 `--reset`）。仓库里不再包含任何真实账号的密码哈希与个人练习记录。

## 目录结构

```text
cloud-interview\
├─ start-all.bat / start-backend.bat / start-frontend.bat / stop.bat
├─ env.example            # 数据库、端口、CORS 配置模板
├─ frontend_server.py     # 前端静态服务（keep-alive + backlog 128）
├─ frontend\              # 页面 + app.js + styles.css + nginx.conf / Dockerfile
├─ backend\
│  ├─ server.py           # 启动入口
│  ├─ db.py               # PG / SQLite 双后端 + 连接池
│  ├─ migrate_sqlite_to_pg.py
│  └─ ruoyi\              # common / framework / system / interview 四层
├─ seed\                  # 题库种子 questions.json(1.44MB)、新闻种子
├─ data\interview.db      # 默认 SQLite 库（空练习记录）
└─ runtime\python\        # 内置 Python 3.12.8 + pg8000
```

## 数据库

仓库里跟包的 `data/interview.db` 是**干净的默认库**，内容为：2630 道题、27 个模块、23 条新闻、1 个账号（`admin`），面试记录、作答、错题、AI 配置均为 0 条。

想回到这个初始状态：

```powershell
.\runtime\python\python.exe backend\server.py --reset
```

`--reset` 会删除 SQLite 文件、重新建表并从 `seed\questions.json` 导题，同时随机生成一个 `admin` 初始口令——**口令只在控制台打印一次**。

切换到 PostgreSQL（多人并发或多实例时才需要）：把 `env.example` 复制为 `.env`，填 `DB_BACKEND=postgres` 与 `DATABASE_URL`，重启后端即可；`/api/health` 里的 `database` 会变成 `postgres`。两套数据互不相通，迁移可用 `backend\migrate_sqlite_to_pg.py`。

## 端口与配置

```powershell
start-backend.bat --port 8790        # 换端口
start-backend.bat --host 0.0.0.0     # 允许局域网/外网访问
```

前端找后端的规则在 `frontend\config.js`：端口为 `5173 / 5174 / 4173` 时自动指向 `http://同主机:8787`；其他端口默认同源 `/api`（交给 Nginx 反代）；也可用 `?api=http://后端地址:端口` 或 `window.CI_API_BASE` 覆盖。

## 分开部署（前端与后端不在同一台机器）

三处必须改，缺一处就会"页面能开但一直报网络错误"：

1. 后端加 `--host 0.0.0.0`（默认只绑 127.0.0.1）。
2. 后端配 CORS 白名单：`CORS_ORIGINS=http://前端地址:端口`。默认只放行 `localhost/127.0.0.1`，其他来源的响应不带 `Access-Control-Allow-Origin`，浏览器会拦。
3. 前端机器上 `frontend_server.py` 监听地址写死为 `127.0.0.1`，要对外提供页面得改这一行，或直接用 `frontend\nginx.conf` + `frontend\Dockerfile`。

## 实测记录（2026-11-30，Windows）

| 检查 | 结果 |
| --- | --- |
| `start-backend.bat` 启动 | `/api/health` 返回 `{"ok":true,"service":"cloud-interview","database":"sqlite",...}` |
| `/api/meta` | 200，13504 字节 |
| `start-frontend.bat` 启动 | index.html 200/4091B、login.html 200/5129B、app.js 200/213483B |
| 从仓库重新克隆后直接运行后端 | 启动成功，健康检查正常，默认口令登录返回 200 |
| 仓库体积 | 27.7 MB（含内置 Python 运行时） |

## 已知边界

1. 批处理里的提示文字是英文——中文写在 `.bat` 里会受代码页影响导致解析出错（UTF-8 与 GBK 两种情况都实测踩过）。
2. 语音作答需在 `.env` 配 ASR，当前 `/api/health` 显示 `asr":"unconfigured"`；AI 出题要在页面里配置模型 Key。
3. 未做安装包、开机自启、自动更新与接口重试。
4. `data\` 目录是运行时数据，删掉即回到空库（下次启动自动重建并导题）。
