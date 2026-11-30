/* ===== 云运维面试舱 · 动态版前端 ===== */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const LETTERS = 'ABCDEFGH';
const LS_CLIENT = 'cloud_interview_client';
const LS_GUEST = 'cloud_interview_guest_mode';

function getClientId() {
  let id = null;
  try { id = localStorage.getItem(LS_CLIENT); } catch (e) {}
  if (!id) {
    id = 'c' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-6);
    try { localStorage.setItem(LS_CLIENT, id); } catch (e) {}
  }
  return id;
}
const CLIENT_ID = getClientId();
const LS_THEME = 'ci_theme_v2';
const THEMES = [
  { id: 'light', name: '浅色（默认）', short: '浅色', sw: '#f3f6fb', ac: '#0f9d8f' },
  { id: 'ocean', name: '海洋蓝', short: '海洋蓝', sw: '#f1f6fd', ac: '#2563eb' },
  { id: 'forest', name: '森林绿', short: '森林绿', sw: '#f2f8f4', ac: '#2f8f5b' },
  { id: 'rose', name: '樱花粉', short: '樱花粉', sw: '#fdf4f8', ac: '#c2477e' },
  { id: 'amber', name: '琥珀橙', short: '琥珀橙', sw: '#fdf9f0', ac: '#c27a1a' },
  { id: 'dark', name: '暗色', short: '暗色', sw: '#070c15', ac: '#2dd4bf' },
];
function currentTheme() {
  const t = document.documentElement.dataset.theme;
  return THEMES.some(x => x.id === t) ? t : 'light';
}
function themeMeta(id) {
  return THEMES.find(x => x.id === id) || THEMES[0];
}
function updateThemeButton() {
  const btn = document.getElementById('themeBtn');
  if (!btn) return;
  const meta = themeMeta(currentTheme());
  btn.innerHTML = `<span class="theme-swatch" style="--sw:${meta.sw};--ac:${meta.ac}"></span>${meta.short}`;
  btn.setAttribute('aria-haspopup', 'true');
  btn.setAttribute('aria-expanded', $('#themeMenu') ? 'true' : 'false');
  btn.setAttribute('aria-label', '选择界面配色主题');
  btn.title = '选择界面配色主题';
}
function applyTheme(theme, persist = true) {
  const t = THEMES.some(x => x.id === theme) ? theme : 'light';
  document.documentElement.dataset.theme = t;
  if (persist) {
    try { localStorage.setItem(LS_THEME, t); } catch (e) {}
  }
  updateThemeButton();
}
function closeThemeMenu() {
  const menu = $('#themeMenu');
  if (menu) menu.remove();
  updateThemeButton();
}
function toggleTheme() {
  if ($('#themeMenu')) { closeThemeMenu(); return; }
  const menu = document.createElement('div');
  menu.className = 'theme-menu';
  menu.id = 'themeMenu';
  menu.setAttribute('role', 'menu');
  menu.innerHTML = `<div class="theme-menu-head">界面配色 · 默认浅色</div>` + THEMES.map(t =>
    `<button class="theme-opt ${t.id === currentTheme() ? 'on' : ''}" role="menuitem" onclick="applyTheme('${t.id}');closeThemeMenu()">
      <span class="theme-swatch" style="--sw:${t.sw};--ac:${t.ac}"></span>${t.name}${t.id === currentTheme() ? '<em>使用中</em>' : ''}
    </button>`).join('');
  document.body.appendChild(menu);
  updateThemeButton();
}
document.addEventListener('click', e => {
  const menu = $('#themeMenu');
  if (!menu) return;
  if (menu.contains(e.target) || (e.target.closest && e.target.closest('#themeBtn'))) return;
  closeThemeMenu();
});

let META = null;
let STATS = null;
let SESS = null;
let REPORT = null;
let AUTH = { authenticated: false, user: null };
let USERS = null;
let USER_EDIT_ID = null;
let REPORT_BACK = 'home';
let REPORT_FILTER = 'all';
let AUTH_MODE = 'login';
const AUTH_VIEWS = ['bank', 'wrong', 'wrong-detail', 'wrong-kp', 'cheat', 'cheat-detail', 'dashboard', 'records', 'help', 'settings', 'modules'];
const GUEST_VIEWS = ['home', 'setup', 'session', 'report', 'news', 'news-detail'];
function guestMode() {
  if (AUTH && AUTH.authenticated) return false;
  try { return localStorage.getItem(LS_GUEST) === '1'; } catch (e) { return false; }
}
function startGuest() {
  try { localStorage.setItem(LS_GUEST, '1'); } catch (e) {}
  location.href = 'index.html';
}
function clearGuestMode() {
  try { localStorage.removeItem(LS_GUEST); } catch (e) {}
}
const ADMIN_VIEWS = ['users'];
let CFG = { mode: 'interview', modules: [], level: 'mix', count: 10, bank: 'official', pickerOpen: false };
let EDITING = null;
let BANK_OPEN = false;
let CHEAT_TYPE = 'all';
let WRONG_CACHE = null;
let WRONG_ANALYSIS = null;
let WRONG_FILTER = { module: 'all', type: 'all' };
let WRONG_SELECT = new Set();
let WRONG_PAGE_IDS = [];
let RECORDS_CACHE = [];
let AI_CFG = { configured: false, base_url: '', model: '', api_key_masked: '' };
let RESUME_STATE = { filename: '', text: '', profile: null, loading: false };
let CHEAT_PAGE_QS = [];
const NEWS_STATE = { month: '', latestDate: '', activeDate: '', loading: false, latestItems: [], detailItems: [] };
const PAGE_SIZE_PREFIX = 'ci_page_size_';
const PAGER_STATE = {};
const PAGER_RENDER = {};
function pageSize(key) {
  try {
    const saved = key ? localStorage.getItem(PAGE_SIZE_PREFIX + key) : null;
    const n = Number(saved);
    return [10, 15, 20].includes(n) ? n : 10;
  } catch (e) { return 10; }
}
function pagerPage(key, total) {
  if (!PAGER_STATE[key]) PAGER_STATE[key] = { page: 1 };
  const pages = Math.max(1, Math.ceil(total / pageSize(key)));
  PAGER_STATE[key].page = Math.min(Math.max(1, PAGER_STATE[key].page || 1), pages);
  return { page: PAGER_STATE[key].page, pages };
}
function pagerGo(key, page) {
  if (!PAGER_STATE[key]) PAGER_STATE[key] = { page: 1 };
  PAGER_STATE[key].page = Math.max(1, Number(page) || 1);
  if (PAGER_RENDER[key]) PAGER_RENDER[key]();
}
function pagerSetSize(key, size) {
  const n = [10, 15, 20].includes(Number(size)) ? Number(size) : 10;
  try { localStorage.setItem(PAGE_SIZE_PREFIX + key, String(n)); } catch (e) {}
  if (!PAGER_STATE[key]) PAGER_STATE[key] = { page: 1 };
  PAGER_STATE[key].page = 1;
  if (PAGER_RENDER[key]) PAGER_RENDER[key]();
}
function pagerHtml(key, total) {
  const size = pageSize(key);
  const { page, pages } = pagerPage(key, total);
  const nums = [];
  const push = n => { if (n >= 1 && n <= pages && !nums.includes(n)) nums.push(n); };
  push(1); push(page - 2); push(page - 1); push(page); push(page + 1); push(page + 2); push(pages);
  nums.sort((a, b) => a - b);
  let nav = '';
  let last = 0;
  nums.forEach(n => {
    if (last && n - last > 1) nav += '<span class="pager-gap">…</span>';
    nav += `<button class="pager-btn ${n === page ? 'on' : ''}" type="button" onclick="pagerGo('${key}',${n})">${n}</button>`;
    last = n;
  });
  return `<div class="pager-bar" data-pager="${key}">
    <span class="pager-total">共 <b>${total}</b> 条</span>
    <label class="pager-size">每页
      <select onchange="pagerSetSize('${key}',this.value)" aria-label="每页条数">
        ${[10, 15, 20].map(n => `<option value="${n}" ${n === size ? 'selected' : ''}>${n}</option>`).join('')}
      </select> 行
    </label>
    <span class="pager-nav">
      <button class="pager-btn" type="button" onclick="pagerGo('${key}',${page - 1})" ${page <= 1 ? 'disabled' : ''}>上一页</button>
      ${nav}
      <button class="pager-btn" type="button" onclick="pagerGo('${key}',${page + 1})" ${page >= pages ? 'disabled' : ''}>下一页</button>
    </span>
  </div>`;
}

/* ---------- 多页面路由（每个页面独立 HTML） ---------- */
const PAGE = document.body.dataset.page || 'index';
const VIEW = document.body.dataset.view || 'home';
const PAGE_URLS = {
  home: 'index.html',
  auth: 'login.html',
  news: 'news.html',
  'news-detail': 'news-detail.html',
  modules: 'modules.html',
  setup: 'setup.html',
  session: 'session.html',
  report: 'report.html',
  bank: 'bank.html',
  wrong: 'wrong.html',
  'wrong-detail': 'wrong-detail.html',
  'wrong-kp': 'wrong-kp.html',
  cheat: 'cheat.html',
  'cheat-detail': 'cheat-detail.html',
  dashboard: 'dashboard.html',
  records: 'records.html',
  users: 'users.html',
  help: 'help.html',
  settings: 'settings.html',
};
const PAGE_TITLES = {
  home: '首页', auth: '登录', news: 'AI 新闻', 'news-detail': '新闻归档',
  modules: '模块分类',
  setup: '模拟面试', session: '答题中', report: '面试报告', bank: '题库管理',
  wrong: '错题本', 'wrong-detail': '错题详情', 'wrong-kp': '易错知识点',
  cheat: '速查卡', 'cheat-detail': '速查详情', dashboard: '学习看板',
  records: '面试记录', users: '用户管理', help: '帮助', settings: '账号设置',
};
function goPage(view, params = {}) {
  const url = PAGE_URLS[view];
  if (!url) return false;
  const qs = new URLSearchParams();
  Object.entries(params || {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') qs.set(k, v);
  });
  const query = qs.toString();
  location.href = url + (query ? '?' + query : '');
  return true;
}
function qsParam(name) {
  try { return new URLSearchParams(location.search).get(name) || ''; } catch (e) { return ''; }
}
function safeNext() {
  const next = qsParam('next');
  return /^[a-z0-9-]+\.html(?:[?#].*)?$/i.test(next) ? next : 'index.html';
}
function bind(id, ev, fn) {
  const el = document.getElementById(id);
  if (el) el.addEventListener(ev, fn);
}


/* ---------- 模块分类 ---------- */
const CATEGORIES = [
  { id: 'fundamentals', name: '计算机基础', desc: '组成原理、操作系统与数据结构算法', ids: ['comp', 'os', 'dsa'] },
  { id: 'languages', name: '编程语言', desc: 'Python、Java、Go 与 C/C++，四套独立题库', ids: ['python', 'java', 'go', 'cpp'] },
  { id: 'system', name: '系统与网络', desc: 'Linux、网络协议与 Shell 工具链', ids: ['linux', 'net', 'shell'] },
  { id: 'cloudnative', name: '容器与云平台', desc: 'Docker、Kubernetes、云资源与 IaC 自动化', ids: ['docker', 'k8s', 'cloud', 'iac'] },
  { id: 'ai', name: 'AI 与智能运维', desc: '大模型、RAG、Agent、推理部署与 AIOps', ids: ['ai'] },
  { id: 'opssec', name: '运维与安全', desc: '监控、故障排查、安全合规、运维实务与 SRE', ids: ['monitor', 'trouble', 'security', 'ops', 'sre'] },
  { id: 'devdata', name: '开发、测试与数据', desc: '应用开发、软件测试、CI/CD、数据库与中间件', ids: ['dev', 'qa', 'cicd', 'db', 'mw'] },
  { id: 'real', name: '真实面试', desc: '面试官高频场景题与现场追问', ids: ['real'] },
  { id: 'career', name: '面试综合', desc: '行为面试、项目复盘、沟通表达与职业规划', ids: ['soft'] },
];
let CAT = 'all';
try {
  const savedCat = localStorage.getItem('ci_cat');
  if (savedCat === 'all' || CATEGORIES.some(c => c.id === savedCat)) CAT = savedCat;
} catch (e) {}

function groupedModules() {
  if (!META) return [];
  const known = new Set();
  const groups = CATEGORIES.map(c => {
    const mods = META.modules.filter(m => c.ids.includes(m.id));
    mods.forEach(m => known.add(m.id));
    return { id: c.id, name: c.name, desc: c.desc, mods: mods };
  });
  const rest = META.modules.filter(m => !known.has(m.id));
  if (rest.length) groups.push({ id: 'other', name: '其他方向', desc: '暂未归类的模块', mods: rest });
  return groups.filter(g => g.mods.length);
}
function groupQuestions(g, bank) {
  return g.mods.reduce((sum, m) => sum + (bank ? moduleQuestionCount(m, bank) : (m.count || 0)), 0);
}

/* ---------- 基础 ---------- */
function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('on'), 2600);
}
function fmtDur(sec) {
  if (sec == null) return '—';
  if (sec < 60) return sec + ' 秒';
  return Math.floor(sec / 60) + ' 分 ' + (sec % 60 ? (sec % 60) + ' 秒' : '钟');
}
function show(view) {
  if (view !== VIEW && PAGE_URLS[view]) {
    goPage(view);
    return;
  }
  $$('.view').forEach(v => v.classList.toggle('on', v.id === 'view-' + view));
  const tabView = view === 'cheat-detail' ? 'cheat' : (view === 'wrong-detail' || view === 'wrong-kp' ? 'wrong' : (view === 'news-detail' ? 'news' : view));
  $$('.tab').forEach(t => t.classList.toggle('on', t.dataset.view === tabView));
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
const API_BASE = ((window.CI_CONFIG && window.CI_CONFIG.apiBase) || '').replace(/\/+$/, '').replace(/\/api$/, '');
function apiUrl(path) { return API_BASE + '/api' + path; }
async function api(path, opts = {}) {
  let res;
  try {
    res = await fetch(apiUrl(path), {
      method: opts.method || 'GET',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', 'X-Client-Id': CLIENT_ID },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
  } catch (e) {
    throw new Error('无法连接后端 API，请确认后端已启动并检查 frontend/config.js');
  }
  let json;
  try { json = await res.json(); }
  catch (e) { throw new Error('服务返回了非 JSON 内容'); }
  if (!json.ok) throw new Error((json.error && json.error.message) || ('请求失败 ' + res.status));
  return json.data;
}
function modName(id) {
  if (id === 'all') return '全部方向';
  if (id === 'multi') return '多模块组卷';
  if (id === 'custom') return '单题练习';
  if (!META) return id;
  const m = META.modules.find(x => x.id === id);
  return m ? m.name : id;
}

/* ---------- 账号与初始化 ---------- */
function emptyStats() {
  return { answered: 0, correct: 0, accuracy: 0, wrong_count: 0, by_module: {}, recent: [] };
}
function closeAuthMenu() {
  const menu = $('#authMenu');
  if (menu) menu.remove();
  const btn = $('#authBtn');
  if (btn) {
    btn.classList.remove('open');
    btn.setAttribute('aria-expanded', 'false');
  }
}
function toggleAuthMenu() {
  if (!AUTH.authenticated) {
    goPage('auth', { next: 'index.html' });
    return;
  }
  if ($('#authMenu')) { closeAuthMenu(); return; }
  const btn = $('#authBtn');
  if (!btn) return;
  const user = AUTH.user || {};
  const isAdmin = user.role === 'admin';
  const menu = document.createElement('div');
  menu.className = 'auth-menu';
  menu.id = 'authMenu';
  menu.setAttribute('role', 'menu');
  menu.innerHTML = `
    <div class="auth-menu-head">
      <span class="user-avatar">${esc(String(user.nickname || user.username || '?').slice(0, 1).toUpperCase())}</span>
      <div><b>${esc(user.nickname || user.username || '')}</b><small>${isAdmin ? '管理员账号' : '普通账号'} · 本机数据隔离</small></div>
    </div>
    <button class="auth-menu-item" role="menuitem" onclick="closeAuthMenu();goPage('settings')">
      <span>账号设置</span><small>资料、主题与 AI 接口</small>
    </button>
    ${isAdmin ? `<button class="auth-menu-item" role="menuitem" onclick="closeAuthMenu();goPage('users')">
      <span>用户管理</span><small>新增、启停与权限</small>
    </button>` : ''}
    <button class="auth-menu-item danger" role="menuitem" onclick="closeAuthMenu();logoutUser()">
      <span>退出登录</span><small>切换账号</small>
    </button>`;
  document.body.appendChild(menu);
  const rect = btn.getBoundingClientRect();
  menu.style.top = Math.round(rect.bottom + 8) + 'px';
  menu.style.right = Math.max(12, Math.round(window.innerWidth - rect.right)) + 'px';
  btn.classList.add('open');
  btn.setAttribute('aria-expanded', 'true');
}
document.addEventListener('click', e => {
  const menu = $('#authMenu');
  if (!menu) return;
  if (menu.contains(e.target) || (e.target.closest && e.target.closest('#authBtn'))) return;
  closeAuthMenu();
});
window.addEventListener('resize', closeAuthMenu);
function applyAuthUI() {
  document.body.classList.add('auth-ready');
  $$('.tab[data-auth]').forEach(t => { t.hidden = !AUTH.authenticated; });
  const isAdmin = !!(AUTH.authenticated && AUTH.user && AUTH.user.role === 'admin');
  document.body.classList.toggle('is-authed', !!AUTH.authenticated);
  $$('.tab[data-admin]').forEach(t => { t.hidden = !isAdmin; });
  $$('[data-admin-block]').forEach(el => { el.hidden = !isAdmin; });
  $$('[data-admin-only]').forEach(el => { el.hidden = !isAdmin; });
  closeAuthMenu();
  const btn = $('#authBtn');
  if (btn) {
    const guest = guestMode();
    const name = AUTH.authenticated ? (AUTH.user.nickname || AUTH.user.username) : '登录 / 注册';
    btn.innerHTML = AUTH.authenticated
      ? `<span class="user-avatar">${esc(String(name).slice(0, 1).toUpperCase())}</span><span class="user-name">${esc(String(name).slice(0, 12))}</span><span class="chev">⌄</span>`
      : (guest ? '游客 · 登录' : '登录 / 注册');
    btn.title = AUTH.authenticated ? '打开账号菜单' : (guest ? '当前为游客模式，点击登录可解锁全部功能' : '登录后解锁全部功能');
    btn.setAttribute('aria-haspopup', AUTH.authenticated ? 'menu' : 'false');
    btn.setAttribute('aria-expanded', 'false');
    btn.classList.toggle('on', AUTH.authenticated);
  }
}
function renderAuth(mode) {
  AUTH_MODE = mode === 'register' ? 'register' : 'login';
  $('#authLoginTab').classList.toggle('on', AUTH_MODE === 'login');
  $('#authRegTab').classList.toggle('on', AUTH_MODE === 'register');
  $('#authTitle').textContent = AUTH_MODE === 'register' ? '创建账号' : '欢迎回来';
  $('#authDesc').textContent = AUTH_MODE === 'register'
    ? '注册后自动登录，学习记录与错题按账号隔离。'
    : '登录后继续你的学习记录与错题分析。';
  $('#authConfirmRow').style.display = AUTH_MODE === 'register' ? '' : 'none';
  $('#authSubmit').textContent = AUTH_MODE === 'register' ? '注册并登录' : '登录';
  $('#authPass').setAttribute('autocomplete', AUTH_MODE === 'register' ? 'new-password' : 'current-password');
  $('#authMsg').textContent = '';
  $('#authMsg').className = 'auth-msg';
}
function showAuth(message, nextOverride) {
  if (VIEW !== 'auth') {
    if (message) {
      try { sessionStorage.setItem('ci_auth_msg', message); } catch (e) {}
    }
    const current = location.pathname.split('/').pop() + location.search;
    const next = nextOverride || (current && current !== 'login.html' ? current : 'index.html');
    goPage('auth', { next });
    return;
  }
  renderAuth('login');
  if (message) {
    const msg = $('#authMsg');
    msg.textContent = message;
    msg.className = 'auth-msg show';
  }
  show('auth');
}
async function submitAuth(e) {
  e.preventDefault();
  const username = $('#authUser').value.trim();
  const password = $('#authPass').value;
  const password2 = $('#authPass2').value;
  const msg = $('#authMsg');
  msg.className = 'auth-msg';
  if (!username || !password) { msg.textContent = '请输入用户名和密码'; msg.classList.add('show'); return; }
  if (AUTH_MODE === 'register' && password !== password2) {
    msg.textContent = '两次输入的密码不一致'; msg.classList.add('show'); return;
  }
  const btn = $('#authSubmit');
  btn.disabled = true;
  btn.textContent = AUTH_MODE === 'register' ? '注册中…' : '登录中…';
  try {
    const data = await api('/auth/' + AUTH_MODE, { method: 'POST', body: { username, password } });
    AUTH = { authenticated: true, user: data.user };
    clearGuestMode();
    const imported = (data.guest_imported || {});
    const importedText = (imported.sessions || imported.wrongs)
      ? `，已归并游客记录 ${imported.sessions || 0} 轮、错题 ${imported.wrongs || 0} 道`
      : '';
    toast((AUTH_MODE === 'register' ? '账号已创建，已自动登录' : '登录成功') + importedText);
    $('#authForm').reset();
    const next = safeNext();
    setTimeout(() => { location.href = next; }, 300);
  } catch (err) {
    msg.textContent = err.message;
    msg.classList.add('show');
    btn.disabled = false;
    btn.textContent = AUTH_MODE === 'register' ? '注册并登录' : '登录';
  }
}
async function logoutUser() {
  if (!(await askConfirm('退出当前账号？', '退出后将回到登录页，本机学习数据仍保留在账号中。', { confirmText: '退出登录' }))) return;
  try {
    await api('/auth/logout', { method: 'POST' });
    AUTH = { authenticated: false, user: null };
    STATS = emptyStats();
    clearGuestMode();
    location.href = 'login.html';
  } catch (e) {
    toast(e.message);
  }
}

/* ---------- 账号设置 ---------- */
function renderThemeGrid() {
  const box = $('#themeGrid');
  if (!box) return;
  const cur = currentTheme();
  box.innerHTML = THEMES.map(t => `
    <button class="theme-card ${t.id === cur ? 'on' : ''}" type="button" style="--sw:${t.sw};--ac:${t.ac}"
      onclick="chooseTheme('${t.id}')" aria-pressed="${t.id === cur}">
      <span class="theme-preview"><i></i><em></em></span>
      <span class="theme-card-copy"><b>${t.name}</b><small>${t.id === 'dark' ? '深色底 · 青绿主色' : '浅色底 · ' + ({ light: '青绿', ocean: '蓝', forest: '绿', rose: '粉', amber: '橙' }[t.id] || '') + '主色'}</small></span>
      ${t.id === cur ? '<span class="theme-on">使用中</span>' : ''}
    </button>`).join('');
}
function chooseTheme(id) {
  applyTheme(id);
  renderThemeGrid();
  toast('已切换到' + themeMeta(id).name);
}
function renderSettingsProfile(counts) {
  const u = AUTH.user || {};
  const avatar = $('#settingsAvatar');
  if (avatar) avatar.textContent = (u.nickname || u.username || 'A').slice(0, 1).toUpperCase();
  if ($('#setUsername')) $('#setUsername').value = u.username || '';
  if ($('#setNickname')) $('#setNickname').value = u.nickname || '';
  if ($('#setEmail')) $('#setEmail').value = u.email || '';
  if ($('#setBio')) $('#setBio').value = u.bio || '';
  const stats = $('#profileStats');
  if (stats) {
    const c = counts || {};
    stats.innerHTML = [
      ['题库', c.questions || 0], ['错题', c.wrong || 0],
      ['面试', c.sessions || 0], ['AI', c.ai_configured ? '已配置' : '未配置'],
    ].map(([k, v]) => `<span><b>${v}</b><em>${k}</em></span>`).join('');
  }
}
function settingsPageInit() {
  if (!AUTH.authenticated) { showAuth('登录后进入账号设置'); return; }
  renderThemeGrid();
  renderSettingsProfile();
  loadProfile();
  loadAIConfig().catch(() => {});
}
async function loadProfile() {
  try {
    const d = await api('/user/profile');
    AUTH.user = d.user;
    renderSettingsProfile(d.counts);
    applyAuthUI();
  } catch (e) {
    const msg = $('#profileMsg');
    if (msg) { msg.textContent = '资料读取失败：' + e.message; msg.className = 'settings-msg bad'; }
  }
}
async function saveProfile(btn) {
  const msg = $('#profileMsg');
  if (btn) btn.disabled = true;
  try {
    const d = await api('/user/profile', { method: 'PUT', body: {
      nickname: $('#setNickname')?.value || '',
      email: $('#setEmail')?.value || '',
      bio: $('#setBio')?.value || '',
    }});
    AUTH.user = d.user;
    applyAuthUI();
    renderSettingsProfile();
    if (msg) { msg.textContent = '资料已保存'; msg.className = 'settings-msg ok'; }
    toast('个人资料已保存');
  } catch (e) {
    if (msg) { msg.textContent = e.message; msg.className = 'settings-msg bad'; }
    toast(e.message);
  } finally {
    if (btn) btn.disabled = false;
  }
}
async function changePassword(btn) {
  const msg = $('#pwMsg');
  const current = $('#pwCurrent')?.value || '';
  const next = $('#pwNew')?.value || '';
  if (!current) { if (msg) { msg.textContent = '请输入当前密码'; msg.className = 'settings-msg bad'; } return; }
  if (next.length < 6) { if (msg) { msg.textContent = '新密码至少 6 位'; msg.className = 'settings-msg bad'; } return; }
  if (btn) btn.disabled = true;
  try {
    await api('/user/password', { method: 'POST', body: { current_password: current, new_password: next } });
    if ($('#pwCurrent')) $('#pwCurrent').value = '';
    if ($('#pwNew')) $('#pwNew').value = '';
    if (msg) { msg.textContent = '密码已修改，下次登录使用新密码'; msg.className = 'settings-msg ok'; }
    toast('密码已修改');
  } catch (e) {
    if (msg) { msg.textContent = e.message; msg.className = 'settings-msg bad'; }
  } finally {
    if (btn) btn.disabled = false;
  }
}

/* ---------- 用户管理（仅管理员） ---------- */
let USERS_LOADING = false;
let USERS_FILTERED = [];
function userRoleLabel(role) { return role === 'admin' ? '管理员' : '普通用户'; }
function userInitial(name) { return (name || '?').trim().slice(0, 1).toUpperCase(); }
function fmtUserDate(v) { return (v || '').replace('T', ' ').slice(0, 16) || '—'; }
function openUsers() {
  if (!AUTH.authenticated) return showAuth('该页面需要管理员登录');
  if ((AUTH.user && AUTH.user.role) !== 'admin') { toast('用户管理仅管理员可用'); return; }
  if (VIEW !== 'users') { goPage('users'); return; }
  loadUsers();
}
async function loadUsers() {
  if (USERS_LOADING) return;
  USERS_LOADING = true;
  const box = $('#userTable');
  if (box) box.innerHTML = '<div class="loading">加载账号中…</div>';
  try {
    const data = await api('/admin/users');
    USERS = data;
    renderUserStats();
    renderUserTable();
  } catch (e) {
    if (box) box.innerHTML = `<div class="empty">用户列表加载失败：${esc(e.message)}</div>`;
    const summary = $('#usersSummary');
    if (summary) summary.textContent = '用户列表加载失败';
    toast(e.message);
  } finally {
    USERS_LOADING = false;
  }
}
const USER_STAT_ICONS = {
  users: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0M16 5.5a3 3 0 0 1 0 5.8M17 14a5 5 0 0 1 3.5 4.7"/></svg>',
  shield: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 4 6v5c0 4.7 3.2 8.2 8 10 4.8-1.8 8-5.3 8-10V6l-8-3Z"/><path d="m9 12 2 2 4-4"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="m8.5 12 2.5 2.5 4.5-5"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M10 9v6M14 9v6"/></svg>',
};
function renderUserStats() {
  if (!USERS) return;
  const s = USERS.summary || {};
  const all = USERS.users || [];
  const total = Number(s.total || 0);
  const admins = Number(s.admins || 0);
  const active = Number(s.active || 0);
  const disabled = Number(s.disabled === undefined ? total - active : s.disabled);
  const online = all.filter(u => u.online).length;
  const rate = total ? Math.round((active / total) * 100) : 0;
  const summary = $('#usersSummary');
  if (summary) {
    summary.textContent = `共 ${total} 个账号 · ${admins} 个管理员 · ${active} 个启用 · ${online} 个在线`;
  }
  const tiles = [
    { tone: 'teal', label: '账号总数', value: total, unit: '个', hint: `${online} 个当前在线`, icon: 'users' },
    { tone: 'blue', label: '管理员', value: admins, unit: '个', hint: '拥有后台管理权限', icon: 'shield' },
    { tone: 'green', label: '已启用', value: active, unit: '个', hint: `启用率 ${rate}%`, icon: 'check', bar: rate },
    { tone: 'amber', label: '已停用', value: disabled, unit: '个', hint: '停用后立即失去登录态', icon: 'pause' },
  ];
  const stats = $('#userStats');
  if (stats) {
    stats.innerHTML = tiles.map(t => `<div class="panel user-stat ${t.tone}">
      <div class="user-stat-head"><span class="user-stat-icon">${USER_STAT_ICONS[t.icon] || ''}</span><span>${t.label}</span></div>
      <div class="user-stat-value">${t.value}<small>${t.unit}</small></div>
      <div class="user-stat-foot">${t.bar === undefined ? '' : `<span class="user-stat-bar"><i style="width:${Math.min(100, Math.max(0, t.bar))}%"></i></span>`}<small>${t.hint}</small></div>
    </div>`).join('');
  }
}
function userFilterChanged() {
  if (PAGER_STATE.users) PAGER_STATE.users.page = 1;
  renderUserTable();
}
function renderUserTable() {
  const box = $('#userTable');
  if (!box) return;
  const all = (USERS && USERS.users) || [];
  const q = ($('#userSearch')?.value || '').trim().toLowerCase();
  const role = $('#userRoleFilter')?.value || 'all';
  const status = $('#userStatusFilter')?.value || 'all';
  const list = all.filter(u => {
    if (q && !u.username.toLowerCase().includes(q)) return false;
    if (role !== 'all' && u.role !== role) return false;
    if (status === 'active' && !u.is_active) return false;
    if (status === 'disabled' && u.is_active) return false;
    return true;
  });
  USERS_FILTERED = list;
  const count = $('#userFilteredCount');
  if (count) count.textContent = `${list.length} / ${all.length}`;
  const pager = $('#usersPager');
  if (!list.length) {
    box.innerHTML = `<div class="users-empty"><b>${all.length ? '没有匹配的账号' : '还没有账号'}</b><span>${all.length ? '调整搜索词或筛选条件后再试。' : '点击右上角“新建用户”创建第一个账号。'}</span></div>`;
    if (pager) pager.innerHTML = '';
    return;
  }
  const { page } = pagerPage('users', list.length);
  const size = pageSize('users');
  const rows = list.slice((page - 1) * size, page * size);
  box.innerHTML = rows.map(u => {
    const self = USERS.current_user_id === u.id;
    const roleClass = u.role === 'admin' ? 'admin' : 'user';
    const statusText = u.is_active ? '启用' : '已停用';
    return `<div class="user-row${u.is_active ? '' : ' is-off'}">
      <div class="user-avatar ${roleClass}">${esc(userInitial(u.username))}</div>
      <div class="user-main">
        <div class="user-name">${esc(u.username)}${self ? '<span class="user-self">当前账号</span>' : ''}</div>
        <div class="user-sub">#${u.id} · 创建于 ${esc(fmtUserDate(u.created_at))}</div>
      </div>
      <div class="user-badges">
        <span class="user-badge role-${roleClass}">${esc(userRoleLabel(u.role))}</span>
        <span class="user-badge status-${u.is_active ? 'on' : 'off'}">${statusText}</span>
        ${u.online ? '<span class="user-badge online"><i></i>在线</span>' : ''}
      </div>
      <div class="user-activity"><b>${u.sessions || 0}</b><span>次面试</span></div>
      <div class="user-actions">
        <button class="btn ghost mini user-edit" type="button" onclick="openUserEdit(${u.id})" title="编辑账号信息或重置密码">编辑</button>
        ${self ? '' : `<button class="btn plain mini" type="button" onclick="toggleUserActive(${u.id})">${u.is_active ? '停用' : '启用'}</button>
        <button class="btn plain mini danger" type="button" onclick="deleteUser(${u.id})">删除</button>`}
      </div>
    </div>`;
  }).join('');
  if (pager) pager.innerHTML = pagerHtml('users', list.length);
}
PAGER_RENDER.users = () => renderUserTable();
function openUserCreate() {
  if (!AUTH.user || AUTH.user.role !== 'admin') { toast('该功能仅管理员可用'); return; }
  USER_EDIT_ID = null;
  renderUserEditor(null);
}
function openUserEdit(id) {
  const u = ((USERS && USERS.users) || []).find(x => x.id === id);
  if (!u) { toast('账号不存在，请刷新列表'); return; }
  USER_EDIT_ID = id;
  renderUserEditor(u);
}
function renderUserEditor(u) {
  const isNew = !u;
  const self = !!(u && AUTH.user && u.id === AUTH.user.id);
  $('#modalCard').className = 'modal-card';
  $('#modalCard').innerHTML = `
    <div class="modal-head">
      <div><h3>${isNew ? '新建用户' : '编辑用户 · ' + esc(u.username)}</h3>
      <p>${isNew ? '创建一个本机账号，并指定角色与初始密码。' : (self ? '当前账号不能降级或停用，可在这里修改密码。' : '可调整角色、启用状态或重置密码。')}</p></div>
      <button class="x" type="button" onclick="closeModal()">关闭</button>
    </div>
    <div class="form-grid">
      <div class="form-row"><label>用户名</label>
        <input id="u_name" type="text" maxlength="20" value="${isNew ? '' : esc(u.username)}" ${isNew ? 'placeholder="2-20 位中文、字母或数字"' : 'readonly style="opacity:.7"'} autocomplete="off">
      </div>
      <div class="form-row"><label>${isNew ? '初始密码' : '新密码'}</label>
        <input id="u_pass" type="password" maxlength="128" placeholder="${isNew ? '至少 6 位' : '留空则不修改'}" autocomplete="new-password">
      </div>
      <div class="form-row"><label>角色</label>
        <select id="u_role" ${self ? 'disabled style="opacity:.6"' : ''}>
          <option value="user" ${u && u.role === 'user' ? 'selected' : ''}>普通用户</option>
          <option value="admin" ${u && u.role === 'admin' ? 'selected' : ''}>管理员</option>
        </select>
      </div>
      <div class="form-row"><label>状态</label>
        <select id="u_active" ${self ? 'disabled style="opacity:.6"' : ''}>
          <option value="1" ${!u || u.is_active ? 'selected' : ''}>启用</option>
          <option value="0" ${u && !u.is_active ? 'selected' : ''}>停用</option>
        </select>
      </div>
    </div>
    <div class="form-error" id="userFormMsg" role="alert"></div>
    <div class="modal-actions">
      <button class="btn plain" type="button" onclick="closeModal()">取消</button>
      <button class="btn primary" id="userSaveBtn" type="button" onclick="saveUser()">${isNew ? '创建账号' : '保存修改'}</button>
    </div>`;
  modalOn(true);
}
async function saveUser() {
  const isNew = !USER_EDIT_ID;
  const username = ($('#u_name')?.value || '').trim();
  const password = $('#u_pass')?.value || '';
  const role = $('#u_role')?.value || 'user';
  const active = ($('#u_active')?.value || '1') === '1';
  const msg = $('#userFormMsg');
  if (msg) { msg.textContent = ''; msg.classList.remove('show'); }
  if (isNew && !username) { if (msg) { msg.textContent = '请输入用户名'; msg.classList.add('show'); } return; }
  if (isNew && !password) { if (msg) { msg.textContent = '请输入初始密码'; msg.classList.add('show'); } return; }
  if (password && password.length < 6) { if (msg) { msg.textContent = '密码至少 6 位'; msg.classList.add('show'); } return; }
  const btn = $('#userSaveBtn');
  if (btn) { btn.disabled = true; btn.textContent = '保存中…'; }
  try {
    const body = isNew
      ? { username, password, role, is_active: active }
      : Object.assign({ role, is_active: active }, password ? { password } : {});
    if (isNew) await api('/admin/users', { method: 'POST', body });
    else await api('/admin/users/' + USER_EDIT_ID, { method: 'PUT', body });
    closeModal();
    toast(isNew ? '账号已创建' : '账号已更新');
    await loadUsers();
  } catch (e) {
    if (msg) { msg.textContent = e.message; msg.classList.add('show'); }
    if (btn) { btn.disabled = false; btn.textContent = isNew ? '创建账号' : '保存修改'; }
  }
}
async function toggleUserActive(id) {
  const u = ((USERS && USERS.users) || []).find(x => x.id === id);
  if (!u || u.id === AUTH.user.id) return;
  const next = !u.is_active;
  if (!(await askConfirm(next ? '启用这个账号？' : '停用这个账号？',
    `${u.username} 将${next ? '恢复登录' : '立即退出所有登录状态，无法继续使用'}。`,
    { confirmText: next ? '启用' : '停用' }))) return;
  try {
    await api('/admin/users/' + id, { method: 'PUT', body: { role: u.role, is_active: next } });
    toast(next ? '账号已启用' : '账号已停用');
    await loadUsers();
  } catch (e) { toast(e.message); }
}
async function deleteUser(id) {
  const u = ((USERS && USERS.users) || []).find(x => x.id === id);
  if (!u || u.id === AUTH.user.id) return;
  if (!(await askConfirm('删除这个账号？',
    `「${u.username}」的登录状态、面试记录、错题本与 AI 配置会一并删除，且不可恢复。`,
    { kicker: '危险操作', confirmText: '删除账号' }))) return;
  try {
    await api('/admin/users/' + id, { method: 'DELETE' });
    toast('账号已删除');
    await loadUsers();
  } catch (e) { toast(e.message); }
}

async function boot() {
  try {
    const [meta, me] = await Promise.all([api('/meta'), api('/auth/me')]);
    META = meta;
    AUTH = me || { authenticated: false, user: null };
    checkAsrStatus().catch(() => {});
    STATS = AUTH.authenticated ? await api('/stats') : emptyStats();
    const conn = $('#connState');
    if (conn) conn.textContent = '服务已连接';
    const hero = $('#heroCount');
    if (hero) hero.textContent = meta.totals.questions;
    applyAuthUI();
    fillBankModuleOptions();

    if (VIEW === 'auth') {
      renderAuth('login');
      show('auth');
      const msg = sessionStorage.getItem('ci_auth_msg') || '';
      if (msg) {
        $('#authMsg').textContent = msg;
        $('#authMsg').className = 'auth-msg show';
        try { sessionStorage.removeItem('ci_auth_msg'); } catch (e) {}
      }
      return;
    }

    if (!AUTH.authenticated && !(guestMode() && GUEST_VIEWS.includes(VIEW))) {
      showAuth('');
      return;
    }
    if (VIEW === 'users' && (!AUTH.authenticated || (AUTH.user && AUTH.user.role) !== 'admin')) {
      toast('用户管理仅管理员可用');
      goPage('home');
      return;
    }

    if (VIEW === 'home') renderHome();
    else if (VIEW === 'modules') renderModules();
    else if (VIEW === 'setup') setupPageInit();
    else if (VIEW === 'session') sessionPageInit();
    else if (VIEW === 'report') reportPageInit();
    else if (VIEW === 'news') openNews();
    else if (VIEW === 'news-detail') openNewsDate(qsParam('date'));
    else if (VIEW === 'bank') openBank();
    else if (VIEW === 'wrong') openWrong();
    else if (VIEW === 'wrong-detail') openWrongDetail();
    else if (VIEW === 'wrong-kp') openWrongKp();
    else if (VIEW === 'cheat') renderCheat();
    else if (VIEW === 'cheat-detail') openCheat(qsParam('module'));
    else if (VIEW === 'dashboard') openDashboard();
    else if (VIEW === 'records') openRecords();
    else if (VIEW === 'users') openUsers();
    else if (VIEW === 'settings') settingsPageInit();
  } catch (e) {
    document.body.classList.add('auth-ready');
    const conn = $('#connState');
    if (conn) conn.textContent = '服务连接失败';
    const note = $('#homeRingNote');
    if (note) note.textContent = '无法连接后端：' + e.message;
    toast('无法连接后端，请确认后端已启动并检查 frontend/config.js');
  }
}

/* ---------- 首页 ---------- */
function modCard(m, mode = 'practice') {
  const st = (STATS.by_module && STATS.by_module[m.id]) || { answered: 0, correct: 0, accuracy: 0 };
  const p = st.answered ? (st.accuracy != null ? st.accuracy : Math.round(st.correct / st.answered * 100)) : 0;
  const cheat = mode === 'cheat';
  return `<button class="mcard" onclick="${cheat ? `openCheat('${m.id}')` : `openSetup('practice','${m.id}')`}">
    <div class="row"><h4>${esc(m.name)}</h4><em>${esc(m.en)}</em></div>
    <div class="desc">${esc(m.description)}</div>
    <div class="pbar"><i style="width:${p}%"></i></div>
    <div class="foot"><span>${m.count} 题</span><span>${cheat ? '查看速查卡' : (st.answered ? '正确率 ' + p + '%' : '未练习')}</span></div>
  </button>`;
}
function catCard(g, mode = 'practice') {
  const st = categoryStats(g);
  const qs = groupQuestions(g);
  const names = g.mods.slice(0, 4).map(m => `<span>${esc(m.name)}</span>`).join('');
  const more = g.mods.length > 4 ? `<span>+${g.mods.length - 4}</span>` : '';
  return `<button class="panel cat-card" onclick="goModules('${g.id}','${mode}')">
    <div class="cat-card-top">
      <div><h4>${esc(g.name)}</h4><div class="cat-en">${esc(g.id)}</div></div>
      <span class="cat-count">${g.mods.length} 个方向</span>
    </div>
    <p>${esc(g.desc)}</p>
    <div class="cat-mods">${names}${more}</div>
    <div class="cat-card-foot"><span>${qs} 题 · ${st.answered ? '正确率 ' + st.accuracy + '%' : '未练习'}</span><b>查看${mode === 'cheat' ? '速查' : '模块'} →</b></div>
  </button>`;
}
function goModules(cat, mode = 'practice') {
  goPage('modules', { cat: cat || 'all', mode: mode === 'cheat' ? 'cheat' : '' });
}
function renderModules() {
  if (!META || !STATS || VIEW !== 'modules') return;
  const groups = groupedModules();
  const mode = qsParam('mode') === 'cheat' ? 'cheat' : 'practice';
  const requested = qsParam('cat');
  const active = groups.find(g => g.id === requested) || groups[0];
  if (!active) return;
  const title = mode === 'cheat' ? '速查卡分类' : '模块分类';
  document.title = `${title} · ${active.name} · 云运维面试舱`;
  const h = $('#modTitle');
  if (h) h.textContent = `${title} / ${active.name}`;
  const sub = $('#modulesSub');
  if (sub) sub.textContent = mode === 'cheat' ? '选择具体方向，查看核心考点与全部题目参考答案' : '选择具体方向，进入该模块的专项练习';
  const nav = $('#modulesNav');
  if (nav) nav.innerHTML = groups.map(g => `
    <button class="cat ${g.id === active.id ? 'on' : ''}" role="tab" aria-selected="${g.id === active.id}"
      onclick="goModules('${g.id}','${mode}')">${esc(g.name)}<b>${g.mods.length}</b></button>`).join('');
  const grid = $('#moduleGrid');
  if (grid) grid.innerHTML = `<div class="modules">${active.mods.map(m => modCard(m, mode)).join('')}</div>`;
  const crumb = $('#modulesCrumb');
  if (crumb) crumb.innerHTML = `<button class="btn plain mini" onclick="goPage('home')">← 返回首页</button><span>${title} / ${esc(active.name)}</span>`;
}
function renderCatNav() { /* 保留给旧调用，首页已改为分类卡片 */ }
function setCategory(id) {
  CAT = id === 'all' || CATEGORIES.some(c => c.id === id) || id === 'other' ? id : 'all';
  try { localStorage.setItem('ci_cat', CAT); } catch (e) {}
  renderHome();
}
function categoryStats(g) {
  let answered = 0, score = 0, touched = 0;
  g.mods.forEach(m => {
    const st = (STATS.by_module && STATS.by_module[m.id]) || null;
    if (!st || !st.answered) return;
    answered += st.answered;
    score += Number(st.score || 0);
    touched += 1;
  });
  return { answered: answered, score: score, accuracy: answered ? Math.round(score / answered * 100) : 0, touched: touched };
}
function renderAbility() {
  if (!META || !STATS) return;
  const groups = groupedModules();
  const rows = groups.map(g => {
    const st = categoryStats(g);
    const color = st.accuracy >= 80 ? 'var(--ok)' : (st.accuracy >= 60 ? 'var(--warn)' : 'var(--bad)');
    return `<button class="ab-row" onclick="practiceCategory('${g.id}')" title="专项练习 ${esc(g.name)}">
      <span class="ab-name">${esc(g.name)}</span>
      <span class="ab-track"><i class="${st.accuracy < 60 ? 'low' : ''}" style="width:${st.accuracy}%"></i></span>
      <span class="ab-pct" style="color:${st.answered ? color : 'var(--muted)'}">${st.answered ? st.accuracy + '%' : '未练'}</span>
      <span class="ab-note">${st.touched}/${g.mods.length} 模块</span>
    </button>`;
  }).join('');

  $('#abilityDash').innerHTML = `
    <div class="panel ability-card">
      <div class="ability-head">
        <div><b>领域掌握度</b><span>按得分折算，点击某行可直接专项练</span></div>
        <button class="btn plain mini" onclick="practiceWeak()">强化薄弱领域</button>
      </div>
      <div class="ab-list">${rows}</div>
    </div>`;
}
function practiceCategory(catId) {
  const g = groupedModules().find(x => x.id === catId);
  if (!g) return;
  CFG = { mode: 'practice', modules: g.mods.map(m => m.id), level: 'mix', count: 10, bank: defaultBank(), pickerOpen: false };
  try { sessionStorage.setItem('ci_setup_cfg', JSON.stringify(CFG)); } catch (e) {}
  goPage('setup');
}
function practiceWeak() {
  const groups = groupedModules();
  const tried = groups.map(g => ({ g: g, st: categoryStats(g) })).filter(x => x.st.answered > 0);
  const target = tried.length
    ? tried.sort((a, b) => a.st.accuracy - b.st.accuracy)[0].g
    : (groups.find(g => g.id === 'fundamentals') || groups[0]);
  if (target) practiceCategory(target.id);
}
function guestLock(text) {
  return `<div class="panel guest-lock">
    <div><b>登录后解锁</b><span>${esc(text)}</span></div>
    <button class="btn ghost mini" onclick="showAuth('登录后即可查看完整学习数据')">登录 / 注册</button>
  </div>`;
}
function renderHome() {
  if (!META || !STATS || VIEW !== 'home') return;
  const authed = AUTH.authenticated;
  const acc = STATS.answered ? Math.round(STATS.correct / STATS.answered * 100) : 0;
  const ring = $('#homeRing');
  if (ring) {
    ring.style.setProperty('--deg', (acc * 3.6) + 'deg');
    const val = ring.querySelector('b');
    if (val) val.textContent = acc + '%';
  }
  const note = $('#homeRingNote');
  if (note) note.innerHTML = !authed
    ? (guestMode()
      ? '游客模式 · 可体验模拟面试<br><span style="color:var(--muted);font-size:11.5px">登录后查看掌握度，练习记录按账号隔离</span>'
      : '登录后查看掌握度<br><span style="color:var(--muted);font-size:11.5px">登录后练习记录按账号隔离</span>')
    : (STATS.answered
      ? `累计作答 <strong>${STATS.answered}</strong> 题，答对 <strong>${STATS.correct}</strong> 题<br><span style="color:var(--muted);font-size:11.5px">统计来自服务端作答记录</span>`
      : '还没有练习记录<br><span style="color:var(--muted);font-size:11.5px">先来一轮 10 题热身</span>');

  if (!authed) {
    $('#statsRow').innerHTML = '';
    $('#abilityDash').innerHTML = guestLock('领域掌握度、薄弱模块定位与训练建议');
  } else {
    const tiles = [
      ['题库总量', META.totals.questions, '题'],
      ['累计作答', STATS.answered, '题'],
      ['历史正确率', acc + '%', ''],
      ['错题待复习', STATS.wrong_count, '题'],
    ];
    $('#statsRow').innerHTML = tiles.map(t =>
      `<div class="panel stat"><div class="k">${t[0]}</div><div class="v">${t[1]}<small>${t[2]}</small></div></div>`
    ).join('');
    renderAbility();
  }

  const groups = groupedModules();
  const h = $('#modTitle');
  if (h) h.textContent = `模块分类 · ${groups.length} 个方向`;
  const sub = $('#modSub');
  if (sub) sub.textContent = '先选分类，再进入具体模块；首页不再铺开全部模块';
  const grid = $('#moduleGrid');
  if (grid) grid.innerHTML = `<div class="cat-grid">${groups.map(catCard).join('')}</div>`;

  // 游客首页把“必须登录”的两个入口直接标出来，避免点进去才被拦。
  const practiceBtn = $('#btnStartPractice');
  const realBtn = $('#btnRealInterview');
  if (practiceBtn) {
    practiceBtn.classList.toggle('needs-auth', !authed);
    practiceBtn.innerHTML = authed ? '按模块专项练'
      : '按模块专项练 <span class="cta-lock">需登录</span>';
    practiceBtn.title = authed ? '按模块专项练习' : '专项练习需要登录账号';
  }
  if (realBtn) {
    realBtn.classList.toggle('needs-auth', !authed);
    realBtn.innerHTML = authed ? '真实模拟'
      : '真实模拟 <span class="cta-lock">需登录</span>';
    realBtn.title = authed ? 'AI 真实模拟面试' : '真实模拟需要登录账号';
  }
}

async function clearHistory() {
  const recs = VIEW === 'records' ? RECORDS_CACHE : ((STATS && STATS.recent) || []);
  if (!recs.length) { toast('暂无可清除的历史记录'); return; }
  if (!(await askConfirm('清除全部答题历史？', '历史成绩、面试记录和学习趋势会被清空；错题本会保留。此操作不可撤销。', { confirmText: '清除历史' }))) return;
  const btn = $('#btnClearRecords') || $('#btnClearHistory');
  if (btn) btn.disabled = true;
  try {
    const r = await api('/history', { method: 'DELETE' });
    STATS = await api('/stats');
    if (VIEW === 'records') {
      RECORDS_CACHE = [];
      $('#recordCount').textContent = '';
      renderRecordsPage();
    } else {
      renderHome();
    }
    toast('已清除 ' + r.cleared + ' 条历史记录');
  } catch (e) {
    toast('清除失败：' + e.message);
  } finally {
    if (btn) btn.disabled = true;
  }
}

/* ---------- 设置 ---------- */
function modeLabel(mode) {
  if (mode === 'interview') return '模拟面试';
  if (mode === 'real') return '真实模拟';
  return '专项练习';
}
function defaultBank() {
  try {
    const saved = localStorage.getItem('ci_bank');
    // 未登录（含游客）只能使用官方题库，不能被上次登录留下的 real/mine 等缓存带偏。
    if (saved === 'official') return 'official';
    if (AUTH.authenticated && ['mine', 'ai', 'imported', 'real'].includes(saved)) return saved;
    if (saved && saved.startsWith('cb_') && AUTH.authenticated && customBankList().some(b => b.id === saved)) return saved;
  } catch (e) {}
  return 'official';
}
function customBankList() {
  const banks = (META && META.banks) || {};
  return Array.isArray(banks.custom) ? banks.custom : [];
}
function bankDisplayName(id) {
  const fixed = { official: '默认题库', mine: '我的全部题库', ai: 'AI 题库', imported: '导入题库', real: '真实模拟题库', all: '全部题库' };
  if (fixed[id]) return fixed[id];
  const b = customBankList().find(x => x.id === id);
  return b ? b.name : '默认题库';
}
function bankInfo() {
  const banks = (META && META.banks) || {};
  return {
    official: banks.official || { questions: 0 },
    mine: banks.mine || { questions: 0 },
    ai: banks.ai || { questions: 0 },
    imported: banks.imported || { questions: 0 },
    real: banks.real || { questions: 0 },
    custom: customBankList(),
  };
}
function moduleBankStats(m, bank = CFG.bank) {
  const b = (m.banks && m.banks[bank]) || null;
  if (bank === 'all') {
    const o = (m.banks && m.banks.official) || {};
    const p = (m.banks && m.banks.mine) || {};
    const r = (m.banks && m.banks.real) || {};
    const levels = {};
    ['1', '2', '3'].forEach(k => {
      levels[k] = Number((o.levels || {})[k] || 0) + Number((p.levels || {})[k] || 0)
        + (m.id === 'real' ? Number((r.levels || {})[k] || 0) : 0);
    });
    return { count: Number(o.count || 0) + Number(p.count || 0), levels };
  }
  if (bank && bank.startsWith('cb_')) {
    return b || { count: 0, levels: {} };
  }
  return b || { count: bank === 'mine' ? 0 : Number(m.count || 0), levels: bank === 'mine' ? {} : (m.levels || {}) };
}
function moduleQuestionCount(m, bank = CFG.bank) {
  return Number(moduleBankStats(m, bank).count || 0);
}
function cfgLevelNum() {
  return { junior: 1, mid: 2, senior: 3, mix: 0 }[CFG.level] ?? 0;
}
function levelText(level) {
  return { 1: '初级', 2: '中级', 3: '高级' }[Number(level)] || '混合';
}
function levelFocus(level) {
  return {
    junior: '基础概念 · 标准操作 · 常见流程，适合 0-2 年',
    mid: '独立排障 · 方案设计 · 变更优化，适合 2-5 年',
    senior: '架构取舍 · 重大故障指挥 · 成本与稳定性，适合 5 年以上',
    mix: '初中高混合，按由易到难排列',
  }[level] || '';
}
function openSetup(mode, moduleId) {
  if (guestMode() && mode !== 'interview') {
    showAuth('游客仅可体验标准模拟面试；专项练习与真实模拟请登录后使用');
    return;
  }
  CFG = {
    mode: mode,
    modules: (moduleId && moduleId !== 'all') ? [moduleId] : (mode === 'real' ? ['real'] : []),
    level: 'mix',
    count: mode === 'real' ? 8 : 10,
    bank: mode === 'real' ? 'real' : defaultBank(),
    pickerOpen: false,
  };
  try { sessionStorage.setItem('ci_setup_cfg', JSON.stringify(CFG)); } catch (e) {}
  goPage('setup');
}
function setupPageInit() {
  const mode = qsParam('mode');
  const moduleId = qsParam('module');
  if (mode === 'interview' || mode === 'practice' || mode === 'real') {
    CFG.mode = mode;
    CFG.modules = moduleId && moduleId !== 'all' ? [moduleId] : (mode === 'real' ? ['real'] : []);
    if (mode === 'real') { CFG.bank = 'real'; CFG.count = 8; }
  } else {
    try {
      const saved = JSON.parse(sessionStorage.getItem('ci_setup_cfg') || 'null');
      if (saved && ['interview', 'practice', 'real'].includes(saved.mode)) CFG = saved;
    } catch (e) {}
  }
  if (guestMode()) {
    if (mode && mode !== 'interview') toast('游客仅可体验标准模拟面试，已为你切换回模拟面试');
    CFG.mode = 'interview';
    CFG.modules = [];
    CFG.bank = 'official';
    CFG.count = 10;
  } else if (CFG.mode === 'real') {
    CFG.bank = 'real';
    if (!CFG.modules.length) CFG.modules = ['real'];
  } else {
    CFG.bank = defaultBank();
  }
  renderSetup();
  loadAIConfig().then(() => { if (VIEW === 'setup' && META) renderSetup(); }).catch(() => {});
}
function setBank(b) {
  const fixed = ['official', 'mine', 'ai', 'imported', 'real', 'all'];
  const custom = customBankList().some(x => x.id === b);
  if (!fixed.includes(b) && !custom) return;
  if (guestMode() && b !== 'official') { toast('游客仅可使用默认题库；其他题库请登录后使用'); return; }
  if (['mine', 'ai', 'imported'].includes(b) && !AUTH.authenticated) { toast('登录后可使用个人题库'); return; }
  if (custom && !AUTH.authenticated) { toast('登录后可使用自定义题库'); return; }
  CFG.bank = b;
  if (b === 'real') CFG.modules = ['real'];
  else if (CFG.modules.length === 1 && CFG.modules[0] === 'real') CFG.modules = [];
  try { localStorage.setItem('ci_bank', b); } catch (e) {}
  renderSetup();
}
function setMode(m) {
  const next = ['interview', 'practice', 'real'].includes(m) ? m : 'interview';
  if (guestMode() && next !== 'interview') {
    showAuth('游客仅可体验标准模拟面试；专项练习与真实模拟请登录后使用');
    return;
  }
  CFG.mode = next;
  if (next === 'real') {
    CFG.modules = ['real'];
    CFG.bank = 'real';
    CFG.count = 8;
  } else if (CFG.modules.length === 1 && CFG.modules[0] === 'real') {
    CFG.modules = [];
    CFG.count = 10;
    CFG.bank = defaultBank();
  }
  renderSetup();
}
function resetSetup() {
  if (CFG.mode === 'real') {
    CFG.modules = ['real'];
    CFG.bank = 'real';
    CFG.level = 'mix';
    CFG.count = 8;
    CFG.pickerOpen = false;
    renderSetup();
    return;
  }
  setAllModules();
  setCount(10);
}
function togglePicker() {
  CFG.pickerOpen = !CFG.pickerOpen;
  renderSetup();
}
function setCfg(k, v) {
  if (k === 'level') CFG.level = v;
  renderSetup();
}
function toggleModule(id) {
  const at = CFG.modules.indexOf(id);
  if (at >= 0) CFG.modules.splice(at, 1);
  else CFG.modules.push(id);
  renderSetup();
}
function setAllModules() {
  CFG.modules = [];
  renderSetup();
}
function setCount(v) {
  const n = Number(v);
  const max = CFG.mode === 'real' ? 30 : 100;
  CFG.count = Number.isFinite(n) ? Math.max(1, Math.min(max, Math.round(n))) : (CFG.mode === 'real' ? 8 : 10);
  renderSetup();
}
function poolCount() {
  if (!META) return 0;
  return META.modules.reduce((sum, m) => {
    if (CFG.modules.length && !CFG.modules.includes(m.id)) return sum;
    const stats = moduleBankStats(m, CFG.bank);
    if (CFG.level === 'mix') return sum + Number(stats.count || 0);
    const key = { junior: '1', mid: '2', senior: '3' }[CFG.level] || '2';
    return sum + Number((stats.levels && stats.levels[key]) || 0);
  }, 0);
}
function resumeSummary(profile) {
  if (!profile) return '';
  return [
    profile.name ? '姓名：' + profile.name : '',
    profile.target_role ? '目标岗位：' + profile.target_role : '',
    profile.years ? '工作年限：' + profile.years : '',
    (profile.skills || []).length ? '技术栈：' + profile.skills.join('、') : '',
    (profile.highlights || []).length ? '项目亮点：' + profile.highlights.join('；') : '',
    (profile.gaps || []).length ? '待验证：' + profile.gaps.join('；') : '',
  ].filter(Boolean).join('\n').slice(0, 1600);
}
function resumeProfileHtml() {
  const p = RESUME_STATE.profile;
  if (!p) return '';
  const tag = (v, cls = '') => `<span class="rp-tag ${cls}">${esc(v)}</span>`;
  return `<div class="resume-profile">
    <div class="rp-head"><b>AI 简历分析</b>${p.target_role ? `<span>${esc(p.target_role)}</span>` : ''}</div>
    ${p.years || p.education ? `<p>${esc([p.years, p.education].filter(Boolean).join(' · '))}</p>` : ''}
    ${(p.skills || []).length ? `<div class="rp-row"><em>技术栈</em>${p.skills.map(x => tag(x)).join('')}</div>` : ''}
    ${(p.highlights || []).length ? `<div class="rp-row"><em>项目亮点</em>${p.highlights.map(x => tag(x, 'ok')).join('')}</div>` : ''}
    ${(p.gaps || []).length ? `<div class="rp-row"><em>待验证</em>${p.gaps.map(x => tag(x, 'warn')).join('')}</div>` : ''}
  </div>`;
}
function resumeBoxHtml() {
  const chars = RESUME_STATE.text.length;
  return `<div class="resume-box">
    <div class="resume-head">
      <div><b>简历深度面</b><span class="real-badge">上传简历 · AI 定制追问</span></div>
      <span class="resume-file">${RESUME_STATE.filename ? esc(RESUME_STATE.filename) + ' · ' : ''}${chars ? chars + ' 字' : '未上传'}</span>
    </div>
    <p>支持 PDF / DOCX / TXT / MD，最大 5 MB。文件只在当前浏览器与后端内存中解析，不写入题库和磁盘。</p>
    <div class="resume-actions">
      <label class="btn ghost mini upload-label">上传简历
        <input type="file" id="resumeFile" accept=".pdf,.docx,.txt,.md,.markdown" onchange="onResumeFilePick(this)">
      </label>
      <span class="resume-hint">${RESUME_STATE.loading ? '正在解析简历…' : (chars >= 30 ? '已就绪，可直接分析出题' : '也可以直接粘贴简历文本')}</span>
    </div>
    <textarea id="resumeText" class="resume-text" rows="4" placeholder="粘贴简历内容：教育背景、技术栈、项目、指标、职责…" oninput="onResumeTextInput(this)">${esc(RESUME_STATE.text)}</textarea>
    ${resumeProfileHtml()}
    <div class="resume-start">
      <button class="btn primary mini" id="btnResumeStart" type="button" onclick="analyzeResumeAndStart(this)" ${chars >= 30 && !RESUME_STATE.loading ? '' : 'disabled'}>AI 分析简历并开始</button>
      <span>${AI_CFG.configured ? '' : '需先在账号设置中配置 AI 接口'}</span>
    </div>
  </div>`;
}
function onResumeTextInput(el) {
  RESUME_STATE.text = el.value;
  RESUME_STATE.profile = null;
  const btn = $('#btnResumeStart');
  if (btn) btn.disabled = RESUME_STATE.text.trim().length < 30;
  const hint = $('.resume-hint');
  if (hint) hint.textContent = RESUME_STATE.text.trim().length >= 30 ? '已就绪，可直接分析出题' : '再补充一些简历内容（至少 30 字）';
}
async function onResumeFilePick(input) {
  const file = input.files && input.files[0];
  if (!file) return;
  if (!AUTH.authenticated) { showAuth('登录后才能上传简历'); input.value = ''; return; }
  if (!/\.(pdf|docx|txt|md|markdown)$/i.test(file.name)) {
    toast('仅支持 PDF、DOCX、TXT、MD 格式'); input.value = ''; return;
  }
  if (file.size > 5 * 1024 * 1024) {
    toast('文件不能超过 5 MB'); input.value = ''; return;
  }
  RESUME_STATE.loading = true;
  RESUME_STATE.filename = file.name;
  const hint = $('.resume-hint');
  if (hint) hint.textContent = '正在解析简历…';
  try {
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    const content = btoa(binary);
    const d = await api('/resume/parse', { method: 'POST', body: { filename: file.name, content } });
    RESUME_STATE.text = d.text || '';
    RESUME_STATE.profile = null;
    RESUME_STATE.loading = false;
    toast(`已解析 ${file.name}：${d.chars} 字${d.truncated ? '（已截取前 1.5 万字）' : ''}`);
    renderSetup();
  } catch (e) {
    RESUME_STATE.filename = '';
    RESUME_STATE.loading = false;
    toast('简历解析失败：' + e.message);
    renderSetup();
  } finally {
    if (input) input.value = '';
  }
}
async function analyzeResumeAndStart(btn) {
  if (!AUTH.authenticated) { showAuth('登录后才能使用简历模拟面试'); return; }
  if (!AI_CFG.configured) {
    toast('请先在账号设置中配置 AI 接口');
    goPage('settings');
    return;
  }
  const text = RESUME_STATE.text.trim();
  if (text.length < 30) { toast('请先上传或粘贴完整简历'); return; }
  const levelNum = cfgLevelNum();
  const count = Math.min(30, Math.max(1, Number(CFG.count) || 8));
  if (btn) { btn.disabled = true; btn.textContent = 'AI 分析简历中…'; }
  try {
    const d = await api('/resume/analyze', { method: 'POST', body: {
      resume_text: text, level: levelNum, count,
    }});
    RESUME_STATE.profile = d.profile || {};
    const drafts = d.drafts || [];
    if (!drafts.length) throw new Error('AI 没有生成题目');
    const imp = await api('/admin/import', { method: 'POST', body: {
      questions: drafts, scope: 'mine', source: 'ai',
    }});
    await refreshMeta();
    const summary = resumeSummary(RESUME_STATE.profile);
    toast(`AI 已分析简历并生成 ${drafts.length} 道题${imp.created ? `（新增 ${imp.created} 题）` : ''}`);
    await startSession(drafts.map(q => q.id), 'real', { resume: summary, resumeMode: true, level: CFG.level, bank: 'real' });
  } catch (e) {
    toast('简历出题失败：' + e.message);
    if (btn) { btn.disabled = false; btn.textContent = 'AI 分析简历并开始'; }
  }
}
function renderSetup() {
  if (!META) { toast('题库还没加载好'); return; }
  const isPractice = CFG.mode === 'practice';
  const isReal = CFG.mode === 'real';
  const levelLabel = {
    junior: '初级 · 应届 / 0-2 年', mid: '中级 · 2-5 年',
    senior: '高级 · 5 年以上', mix: '混合 · 由易到难',
  };
  const modeSwitch = `<div class="mode-hero">
    <div class="mode-hero-copy"><label>选择模式</label><span>模式决定流程、判分节奏与是否启用 AI 追问，先选模式再配置题量。</span></div>
    <div class="mode-switch">
      ${[
        { id: 'interview', n: '模拟面试', d: '完整流程 · 提交后统一复盘', tag: '标准' },
        { id: 'practice', n: '专项练习', d: '逐题提交 · 立即看答案与解析', tag: '刷题' },
        { id: 'real', n: '真实模拟', d: '面试官真题 + AI 现场追问', tag: 'AI' },
      ].filter(m => !guestMode() || m.id === 'interview').map(m => `<button class="mode-btn ${CFG.mode === m.id ? 'on' : ''}" type="button" onclick="setMode('${m.id}')">
        <span class="mode-btn-tag">${m.tag}</span><b>${m.n}</b><small>${m.d}</small>
      </button>`).join('')}
    </div>
  </div>`;
  const realCard = `
    <div class="real-card">
      <span class="rc-ico">REAL</span>
      <div class="rc-copy">
        <h4>真实模拟 <span class="real-badge">面试官高频真题</span> <span class="pill acc">可调用 AI</span></h4>
        <p>按真实面试节奏发问：自我介绍、项目深挖、故障处理、方案设计、离职动机等。可以上传简历，让 AI 先分析经历，再围绕项目现场追问。</p>
      </div>
      <div class="rc-actions">
        <button class="btn primary mini" type="button" onclick="startRealAI(this)" ${AUTH.authenticated ? '' : 'disabled'}>AI 面试官出题</button>
        <button class="btn ghost mini" type="button" onclick="setMode('real')">用高频真题</button>
      </div>
      <div class="rc-note">简历题与 AI 题仅当前账号可见；真实模拟需配置 AI 接口后才能开始，主观题由 AI 评分，自评不计入总分。</div>
      ${resumeBoxHtml()}
    </div>`;
  const levelChips = ['junior', 'mid', 'senior', 'mix'].map(k =>
    `<button class="chip ${CFG.level === k ? 'on' : ''}" onclick="setCfg('level','${k}')">${levelLabel[k]}</button>`
  ).join('');
  const levelCards = [
    { id: 'junior', n: '初级', d: '基础概念、标准操作、常见流程', who: '应届 / 0-2 年' },
    { id: 'mid', n: '中级', d: '独立排障、方案设计、变更优化', who: '2-5 年' },
    { id: 'senior', n: '高级', d: '架构取舍、重大故障指挥、成本与稳定性', who: '5 年以上' },
    { id: 'mix', n: '混合', d: '初中高按比例混合，由易到难', who: '不确定时选它' },
  ].map(x => `<button class="level-card ${CFG.level === x.id ? 'on' : ''}" type="button" onclick="setCfg('level','${x.id}')">
      <b>${x.n}</b><span>${x.d}</span><em>${x.who}</em>
    </button>`).join('');
  const banks = bankInfo();
  const bankChips = [
    { id: 'official', name: '默认题库', count: banks.official.questions, note: '全员共享 · 只读' },
    { id: 'real', name: '真实模拟题库', count: banks.real.questions, note: '高频真题 + 简历/AI 题' },
    { id: 'ai', name: 'AI 题库', count: banks.ai.questions, note: '当前账号的 AI 题' },
    { id: 'imported', name: '导入题库', count: banks.imported.questions, note: '本人导入/新增' },
    { id: 'mine', name: '我的全部题库', count: banks.mine.questions, note: 'AI + 导入 + 新增' },
  ].concat((banks.custom || []).map(b => ({ id: b.id, name: b.name, count: b.questions, note: '自定义分组' })))
    .map(b => {
    const disabled = guestMode() ? b.id !== 'official' : (!['official', 'real'].includes(b.id) && !AUTH.authenticated);
    return `<button class="chip ${CFG.bank === b.id ? 'on' : ''}" ${disabled ? 'disabled' : ''} onclick="setBank('${b.id}')">${esc(b.name)}<i>${b.count}</i><small>${esc(b.note)}</small></button>`;
  }).join('');
  const bankName = bankDisplayName(CFG.bank);
  const bankHint = !banks.mine.questions
    ? '真实题库包含 30 道高频真题；登录后上传简历或用 AI 出题，会追加到你的个人真实题库。'
    : `当前题库：${bankName}${['official', 'real'].includes(CFG.bank) ? '（含公共题，个人题仅自己可见）' : '（仅当前账号可见）'}；切换题库会重新计算可抽题量。`;

  const allSelected = CFG.modules.length === 0;
  const moduleGroups = groupedModules().map(g => `
    <div class="mod-pick">
      <span class="pick-cat">${esc(g.name)}<em>${g.mods.length} 个方向 · ${groupQuestions(g, CFG.bank)} 题</em></span>
      <div class="chips">${g.mods.map(m => {
        const on = CFG.modules.includes(m.id) ? 'on' : '';
        const n = moduleQuestionCount(m, CFG.bank);
        return `<button class="chip module-chip ${on}" ${n ? '' : 'disabled'} onclick="toggleModule('${m.id}')">${esc(m.name)}<i>${n}</i></button>`;
      }).join('')}</div>
    </div>`).join('');
  const modulePicker = `
    <div class="pick-all ${allSelected ? 'on' : ''}">
      <button class="chip ${allSelected ? 'on' : ''}" onclick="setAllModules()">全部方向</button>
      <span>不选具体模块时，从当前题库的全部 ${META.modules.length} 个模块抽题</span>
    </div>
    ${moduleGroups}`;

  const counts = isReal ? [5, 8, 10, 15, 20, 30] : [10, 15, 20, 30];
  const countChips = counts.map(c =>
    `<button class="chip ${Number(CFG.count) === c ? 'on' : ''}" onclick="setCount(${c})">${c} 题</button>`
  ).join('');
  const pool = poolCount();
  const take = Math.min(Number(CFG.count) || 1, pool);
  const chosen = CFG.modules.length
    ? CFG.modules.map(modName).join('、')
    : '全部模块';
  const title = isReal ? '真实模拟设置' : (isPractice ? '专项练习设置' : '模拟面试设置');
  const sub = isReal
    ? '选择岗位级别和题量，系统从真实面试题库抽题；结束后由 AI 统一评分，自评只作参考'
    : (isPractice ? '可跨模块组卷，提交后立即显示参考答案与解析' : '可自由组合多个模块，过程中不显示对错，结束后统一复盘');
  const startText = isReal ? '开始真实模拟' : (isPractice ? '开始练习' : '开始面试');
  const footNote = isReal
    ? '真实模拟只选岗位级别与题量，结束后由 AI 对主观题统一评分，自评仅供参考'
    : (isPractice ? '提交后立即显示参考答案与解析' : '结束后生成模块得分与补强建议');

  const bankField = isReal ? '' : `
    <div class="field">
      <label>题库来源</label>
      <div class="chips bank-chips">${bankChips}</div>
      <div class="hint">${bankHint}</div>
    </div>`;
  const moduleField = isReal ? '' : `
    <div class="field">
      <div class="field-head">
        <label>抽题范围（可多选）</label>
        <button class="btn plain mini picker-toggle" type="button" onclick="togglePicker()">
          ${CFG.pickerOpen ? '收起模块' : '展开多选'}<i class="chev ${CFG.pickerOpen ? 'up' : ''}"></i>
        </button>
      </div>
      <div class="pick-bar"><span class="pick-summary">已选：${esc(chosen)}</span><em>可用 ${pool} 题</em></div>
      ${CFG.pickerOpen ? `<div class="module-picker">${modulePicker}</div>` : ''}
      <div class="hint">跨模块抽题会在所选范围内按模块轮转分配，尽量保证每个所选模块都有题。</div>
    </div>`;

  $('#setupBody').innerHTML = `
    <h2>${title}</h2>
    <p class="sub">${sub}</p>
    ${guestMode() ? `<div class="panel guest-lock">
      <div><b>游客体验</b><span>可完成标准模拟面试并查看本轮结果；专项练习、真实模拟、题库与学习数据需登录后使用。</span></div>
      <button class="btn ghost mini" type="button" onclick="showAuth('登录后解锁完整功能')">登录 / 注册</button>
    </div>` : ''}
    <div class="setup-cta-bar">
      <div class="setup-cta-copy">
        <b>${startText}</b>
        <span>${esc(bankName)} · ${esc(chosen)} · 本轮 ${take} 题</span>
      </div>
      <button class="btn primary" type="button" onclick="startSession()" ${pool ? '' : 'disabled'}>${startText}</button>
    </div>
    ${modeSwitch}
    ${isReal ? realCard : ''}
    ${bankField}
    ${moduleField}
    <div class="field">
      <label>岗位级别${isReal ? '（等级越高，题目越难）' : ''}</label>
      ${isReal ? `<div class="level-cards">${levelCards}</div><div class="hint">${levelFocus(CFG.level)}</div>` : `<div class="chips">${levelChips}</div>`}
    </div>
    <div class="field">
      <label>题量（1-${isReal ? 30 : 100}，可自定义）</label>
      <div class="chips count-chips">${countChips}
        <span class="count-custom"><input id="countInput" class="count-input" type="number" min="1" max="${isReal ? 30 : 100}"
          value="${CFG.count}" onchange="setCount(this.value)"> 题</span>
      </div>
      <div class="hint">当前范围可用 ${pool} 题，本轮抽取 ${take} 题${pool < Number(CFG.count) ? '（已按可用题量自动收窄）' : ''}</div>
    </div>
    <div class="start-row">
      <button class="btn primary" onclick="startSession()" ${pool ? '' : 'disabled'}>${startText}</button>
      <button class="btn plain" onclick="resetSetup()">重置</button>
      <span class="count-note">${footNote}</span>
    </div>`;
}

/* ---------- 会话 ---------- */
const FU_LIMIT_KEY = 'ci_followup_limit';
function followupLimitValue() {
  try {
    const n = Number(localStorage.getItem(FU_LIMIT_KEY));
    return n >= 1 && n <= 20 ? Math.round(n) : 5;
  } catch (e) { return 5; }
}
function normalizeFollowupLimit(v) {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return 5;
  return Math.min(20, Math.max(1, n));
}
function newSessionEntry() {
  return { picked: [], text: '', self: null, saved: false, followups: [], followupsLoaded: false, followupsLoading: false };
}
async function startSession(ids, mode, extraCfg) {
  const targetMode = Array.isArray(ids) ? (mode || 'practice') : CFG.mode;
  if (targetMode === 'real' && !AI_CFG.configured) {
    toast('真实模拟需要 AI 评分，请先在账号设置中配置 AI 接口');
    goPage('settings');
    return;
  }
  let body;
  if (Array.isArray(ids)) {
    const lvl = (extraCfg && extraCfg.level) || CFG.level || 'mix';
    body = {
      mode: mode || 'practice',
      ids: ids,
      level: ['junior', 'mid', 'senior', 'mix'].includes(lvl) ? lvl : 'mix',
      bank: (extraCfg && extraCfg.bank) || CFG.bank || 'official',
    };
  } else {
    const pool = poolCount();
    const count = Math.min(Number(CFG.count) || 1, pool);
    if (!count) { toast('该筛选下没有题目'); return; }
    body = { mode: CFG.mode, bank: CFG.bank, modules: CFG.modules, level: CFG.level, count: count };
  }
  try {
    const data = await api('/sessions', { method: 'POST', body });
    SESS = {
      id: data.session.id, mode: data.session.mode, module: data.session.module,
      level: data.session.level, total: data.session.total, qs: data.questions,
      idx: 0, entries: {}, saving: false, finalizing: false,
      startedAt: Date.now(), timer: null, followupLimit: followupLimitValue(),
      cfg: Object.assign(
        Array.isArray(ids) ? { mode: mode || 'practice' } : { ...CFG, modules: CFG.modules.slice() },
        extraCfg || {}
      ),
    };
    data.questions.forEach(q => {
      SESS.entries[q.id] = newSessionEntry();
    });
    SESS.timer = setInterval(() => {
      const box = $('#timerBox b');
      if (box && SESS) box.textContent = fmtDur(Math.floor((Date.now() - SESS.startedAt) / 1000));
    }, 1000);
    try {
      sessionStorage.setItem('ci_session', JSON.stringify({
        id: SESS.id, mode: SESS.mode, module: SESS.module, level: SESS.level,
        total: SESS.total, qs: SESS.qs, cfg: SESS.cfg, startedAt: SESS.startedAt,
        followupLimit: SESS.followupLimit,
      }));
    } catch (e) {}
    goPage('session', { sid: SESS.id });
  } catch (e) {
    toast(e.message);
  }
}
async function startRealAI(btn) {
  if (!AUTH.authenticated) { showAuth('登录后可用 AI 面试官出题'); return; }
  if (!AI_CFG.configured) {
    toast('请先在账号设置中配置 AI 接口');
    goPage('settings');
    return;
  }
  CFG.mode = 'real';
  CFG.bank = 'real';
  CFG.modules = ['real'];
  CFG.count = Math.min(30, Math.max(1, Number(CFG.count) || 8));
  if (btn) { btn.disabled = true; btn.textContent = 'AI 出题中…'; }
  try {
    const d = await api('/ai/generate', { method: 'POST', body: {
      module: 'real', level: cfgLevelNum(), count: CFG.count, style: 'interview',
    }});
    const drafts = d.drafts || [];
    if (!drafts.length) throw new Error('AI 没有生成可用题目');
    const imp = await api('/admin/import', { method: 'POST', body: {
      questions: drafts, scope: 'mine', source: 'ai',
    }});
    const ids = drafts.map(q => q.id);
    await refreshMeta();
    toast(`AI 面试官已准备 ${ids.length} 道题${imp.created ? `（新增 ${imp.created} 题）` : ''}，开始真实模拟`);
    await startSession(ids, 'real', { level: CFG.level, bank: 'real' });
  } catch (e) {
    toast('AI 出题失败：' + e.message + '，已切换为内置高频真题');
    setMode('real');
    await startSession();
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'AI 面试官出题'; }
  }
}
function hydrateSession(data, localSaved) {
  SESS = {
    id: data.session.id, mode: data.session.mode, module: data.session.module,
    level: data.session.level, total: data.session.total, qs: data.questions,
    idx: 0, entries: {}, saving: false, finalizing: false, timer: null,
    startedAt: (localSaved && localSaved.id === data.session.id && localSaved.startedAt) || Date.now(),
    followupLimit: normalizeFollowupLimit((localSaved && localSaved.followupLimit) || followupLimitValue()),
    cfg: (localSaved && localSaved.id === data.session.id && localSaved.cfg) || null,
  };
  SESS.qs.forEach(q => { SESS.entries[q.id] = newSessionEntry(); });
  (data.answers || []).forEach(a => {
    const e = SESS.entries[a.question_id];
    if (!e) return;
    e.picked = Array.isArray(a.picked) ? a.picked.map(Number).filter(Number.isInteger) : [];
    e.text = a.text || '';
    e.self = a.self_assessment || null;
    e.saved = true;
  });
  SESS.timer = setInterval(() => {
    const box = $('#timerBox b');
    if (box && SESS) box.textContent = fmtDur(Math.floor((Date.now() - SESS.startedAt) / 1000));
  }, 1000);
}


function sessionPageInit() {
  const sid = qsParam('sid');
  if (!sid) { toast('缺少会话编号'); goPage('home'); return; }
  let saved = null;
  try { saved = JSON.parse(sessionStorage.getItem('ci_session') || 'null'); } catch (e) {}

  // 登录用户与游客都优先从服务端恢复：刷新页面后能拿回已保存的作答、题号和计时。
  if (AUTH.authenticated || guestMode()) {
    const body = $('#sessionBody');
    if (body) body.innerHTML = '<div class="loading">正在恢复本轮作答…</div>';
    api('/sessions/' + encodeURIComponent(sid)).then(data => {
      if (data.session.finished) {
        try { sessionStorage.removeItem('ci_session'); } catch (e) {}
        location.href = 'report.html?sid=' + encodeURIComponent(sid);
        return;
      }
      hydrateSession(data, saved);
      renderQuestion();
    }).catch(e => { toast(e.message); goPage('home'); });
    return;
  }

  // 未登录或会话失效时没有服务端登录态，只能用本地草稿。
  if (saved && saved.id === sid && Array.isArray(saved.qs)) {
    SESS = Object.assign({}, saved, {
      idx: 0, entries: {}, saving: false, finalizing: false, timer: null,
      startedAt: saved.startedAt || Date.now(),
      followupLimit: normalizeFollowupLimit(saved.followupLimit || followupLimitValue()),
    });
    SESS.qs.forEach(q => { SESS.entries[q.id] = newSessionEntry(); });
    SESS.timer = setInterval(() => {
      const box = $('#timerBox b');
      if (box && SESS) box.textContent = fmtDur(Math.floor((Date.now() - SESS.startedAt) / 1000));
    }, 1000);
    renderQuestion();
    return;
  }
  toast('登录态已失效，无法恢复本轮，请重新开始');
  goPage('home');
}

function curQ() { return SESS ? SESS.qs[SESS.idx] : null; }
function curEntry(q) { return SESS.entries[(q || curQ()).id]; }
function hasAnyInput(e) { return e.picked.length > 0 || !!e.text.trim() || !!e.self || !!(e.followups || []).some(f => (f.answer || '').trim()); }
function savedCount() {
  return SESS ? SESS.qs.reduce((n, q) => n + (SESS.entries[q.id].saved ? 1 : 0), 0) : 0;
}
function entryProblem(q, e) {
  if (q.type === 'k') {
    if (!e.text.trim()) return '先写下思路，至少写关键词';
    if (!e.self) return '先选择自评档位';
  } else if (!e.picked.length) {
    return '请至少选择一项';
  }
  return '';
}
function updateDraft(v) {
  if (!SESS) return;
  const e = curEntry();
  e.text = v;
  e.saved = false;
}
function pick(i) {
  if (!SESS || SESS.finalizing) return;
  const q = curQ();
  const e = curEntry(q);
  if (q.type === 's') {
    e.picked = [i];
  } else {
    const at = e.picked.indexOf(i);
    if (at >= 0) e.picked.splice(at, 1); else e.picked.push(i);
    e.picked.sort((a, b) => a - b);
  }
  e.saved = false;
  renderQuestion();
}
function setSelf(v) {
  if (!SESS || SESS.finalizing) return;
  const e = curEntry();
  e.self = v;
  e.saved = false;
  renderQuestion();
}

function followupText(text) {
  return String(text || '').replace(/^【AI追问】\s*/, '');
}

/* ---------- 语音面试：浏览器录音 + 服务端 ASR ---------- */
const VOICE_MAX_MS = 120000;
const VOICE_MAX_BYTES = 8 * 1024 * 1024;
const VOICE = {
  recorder: null, stream: null, chunks: [], target: null,
  startedAt: 0, timer: null, recording: false, starting: false, uploading: false, cancelled: false, mime: '',
};
const ASR_STATUS = { checked: false, configured: false };
let TTS_UTTERANCE = null;

async function checkAsrStatus() {
  try {
    const res = await fetch(apiUrl('/health'), { credentials: 'include' });
    const h = await res.json();
    ASR_STATUS.checked = true;
    ASR_STATUS.configured = !!(h && (h.asr === 'configured' || (h.data && h.data.asr === 'configured')));
  } catch (e) {
    ASR_STATUS.checked = false;
    ASR_STATUS.configured = false;
  }
  updateVoiceUI();
}

function voiceTargetEl(target) {
  if (!target) return null;
  if (target.type === 'main') return $('#ansBox');
  if (target.type === 'followup') return $('#fuAnswer' + target.index);
  return null;
}

function voiceTargetName(target) {
  if (!target) return '';
  return target.type === 'main' ? '本题' : `追问 ${target.index + 1}`;
}

function updateVoiceUI(forcedText) {
  const recording = !!VOICE.recording;
  const starting = !!VOICE.starting;
  const uploading = !!VOICE.uploading;
  const asrBlocked = ASR_STATUS.checked && !ASR_STATUS.configured;
  const active = VOICE.target;
  const mainBtn = $('#voiceStartBtn');
  if (mainBtn) {
    const mine = active && active.type === 'main';
    mainBtn.textContent = asrBlocked && !recording && !starting ? '语音转写未配置' : starting && mine ? '请求麦克风中…' : recording && mine ? '停止并转写' : '开始语音作答';
    mainBtn.disabled = asrBlocked || starting || uploading || (recording && !mine);
  }
  const mainStatus = $('#voiceStatus');
  if (mainStatus) {
    const mine = active && active.type === 'main';
    const stateText = asrBlocked && !recording && !starting && !uploading ? '未配置 ASR，请先用文字作答' : starting && mine ? '等待麦克风授权…' : uploading && mine ? '转写中…' : recording && mine ? '录音中' : (forcedText && mine ? forcedText : '未录音');
    mainStatus.textContent = stateText;
    mainStatus.className = 'voice-status' + (recording && mine ? ' rec' : (starting || uploading) && mine ? ' busy' : forcedText && mine ? ' ok' : '');
  }
  const mainTimer = $('#voiceTimer');
  if (mainTimer) mainTimer.textContent = recording && active && active.type === 'main' ? fmtDur(Math.floor((Date.now() - VOICE.startedAt) / 1000)) : '00:00';
  if (!SESS) return;
  const e = curEntry(curQ());
  const list = (e && e.followups) || [];
  list.forEach((_, i) => {
    const btn = $('#fuVoiceBtn' + i);
    if (btn) {
      const mine = active && active.type === 'followup' && active.index === i;
      btn.textContent = asrBlocked && !recording && !starting ? '语音转写未配置' : starting && mine ? '请求麦克风中…' : recording && mine ? '停止并转写' : '语音回答';
      btn.disabled = asrBlocked || starting || uploading || (recording && !mine);
    }
    const st = $('#fuVoiceState' + i);
    if (st) {
      const mine = active && active.type === 'followup' && active.index === i;
      st.textContent = asrBlocked && !recording && !starting && !uploading ? '未配置 ASR，请先用文字作答' : starting && mine ? '等待麦克风授权…' : uploading && mine ? '转写中…' : recording && mine ? '录音中' : (forcedText && mine ? forcedText : '未录音');
      st.className = 'voice-status' + (recording && mine ? ' rec' : (starting || uploading) && mine ? ' busy' : forcedText && mine ? ' ok' : '');
    }
  });
}

function pickVoiceMime() {
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
  for (const mime of candidates) {
    try { if (window.MediaRecorder && MediaRecorder.isTypeSupported(mime)) return mime; } catch (e) {}
  }
  return '';
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const value = String(reader.result || '');
      resolve(value.includes(',') ? value.split(',', 2)[1] : value);
    };
    reader.onerror = () => reject(new Error('音频读取失败'));
    reader.readAsDataURL(blob);
  });
}

async function toggleVoiceAnswer(type = 'main', index = -1) {
  if (VOICE.recording && VOICE.target && VOICE.target.type === type && VOICE.target.index === index) {
    stopVoiceAnswer(false);
    return;
  }
  if (VOICE.uploading) { toast('上一条语音正在转写，请稍候'); return; }
  if (VOICE.recording) { toast('请先停止当前录音，再开始新的录音'); return; }
  await startVoiceRecording(type, index);
}

async function startVoiceRecording(type, index) {
  if (VOICE.uploading || VOICE.starting) return;
  if (ASR_STATUS.checked && !ASR_STATUS.configured) {
    toast('语音转写服务未配置，请先用文字作答');
    return;
  }
  const target = { type, index };
  const el = voiceTargetEl(target);
  if (!el) { toast('没有找到语音输入框'); return; }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
    toast('当前浏览器不支持服务端语音录制，请使用文字作答');
    return;
  }
  VOICE.target = target;
  VOICE.starting = true;
  VOICE.cancelled = false;
  updateVoiceUI();
  let stream = null;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    if (VOICE.cancelled) {
      try { stream.getTracks().forEach(t => t.stop()); } catch (e) {}
      VOICE.starting = false;
      VOICE.target = null;
      VOICE.cancelled = false;
      updateVoiceUI();
      return;
    }
    VOICE.stream = stream;
    VOICE.chunks = [];
    VOICE.startedAt = Date.now();
    VOICE.uploading = false;
    const mime = pickVoiceMime();
    VOICE.mime = mime || '';
    const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
    VOICE.recorder = recorder;
    recorder.ondataavailable = ev => { if (ev.data && ev.data.size) VOICE.chunks.push(ev.data); };
    recorder.onstop = () => finishVoiceRecording();
    recorder.start(300);
    VOICE.recording = true;
    VOICE.starting = false;
    stopSpeak();
    VOICE.timer = setInterval(() => {
      if (!VOICE.recording) return;
      updateVoiceUI();
      if (Date.now() - VOICE.startedAt >= VOICE_MAX_MS) stopVoiceAnswer(false);
    }, 1000);
    updateVoiceUI();
    toast('录音已开始，完成后点“停止并转写”');
  } catch (err) {
    if (stream) {
      try { stream.getTracks().forEach(t => t.stop()); } catch (e) {}
    }
    stopVoiceStream();
    VOICE.starting = false;
    VOICE.cancelled = false;
    VOICE.target = null;
    toast('无法打开麦克风：' + (err && err.message ? err.message : '请检查系统权限'));
    updateVoiceUI();
  }
}

function stopVoiceAnswer(cancel = false) {
  if (!VOICE.recording) return;
  VOICE.cancelled = !!cancel;
  try { if (VOICE.recorder && VOICE.recorder.state !== 'inactive') VOICE.recorder.stop(); } catch (e) {
    finishVoiceRecording();
  }
}

function cancelVoiceAnswer() {
  if (VOICE.uploading) { toast('语音正在转写，无法取消'); return; }
  if (VOICE.starting) { VOICE.cancelled = true; toast('已取消本次语音作答，等待麦克风响应'); updateVoiceUI(); return; }
  if (VOICE.recording) stopVoiceAnswer(true);
  else { VOICE.target = null; updateVoiceUI(); }
}

function stopVoiceStream() {
  if (VOICE.stream) {
    try { VOICE.stream.getTracks().forEach(t => t.stop()); } catch (e) {}
  }
  VOICE.stream = null;
  VOICE.recorder = null;
}

function finishVoiceRecording() {
  if (VOICE.timer) { clearInterval(VOICE.timer); VOICE.timer = null; }
  const chunks = VOICE.chunks.slice();
  const target = VOICE.target;
  const cancelled = VOICE.cancelled;
  const duration = Math.max(0, Date.now() - VOICE.startedAt);
  VOICE.recording = false;
  VOICE.cancelled = false;
  stopVoiceStream();
  if (cancelled) {
    VOICE.chunks = [];
    VOICE.target = null;
    updateVoiceUI();
    return;
  }
  VOICE.chunks = [];
  if (!chunks.length) {
    VOICE.target = null;
    toast('没有录到音频，请重试');
    updateVoiceUI();
    return;
  }
  const blob = new Blob(chunks, { type: VOICE.mime || 'audio/webm' });
  uploadVoiceBlob(blob, target, duration);
}

async function uploadVoiceBlob(blob, target, duration) {
  if (!target) return;
  if (blob.size > VOICE_MAX_BYTES) {
    toast('录音过大，请控制在 2 分钟以内');
    VOICE.target = null;
    updateVoiceUI();
    return;
  }
  VOICE.uploading = true;
  updateVoiceUI();
  try {
    const audio = await blobToBase64(blob);
    const d = await api('/voice/transcribe', {
      method: 'POST',
      body: { audio, mime: blob.type || VOICE.mime || 'audio/webm', duration_ms: duration },
    });
    const text = String((d && d.text) || '').trim();
    if (!text) throw new Error('转写结果为空');
    applyVoiceTranscript(target, text);
    toast('语音已转写，请核对文字后保存');
  } catch (err) {
    toast('语音转写失败：' + err.message);
  } finally {
    VOICE.uploading = false;
    VOICE.target = null;
    updateVoiceUI();
  }
}

function applyVoiceTranscript(target, text) {
  const el = voiceTargetEl(target);
  if (!el) { toast('输入框已切换，转写文字未填入，请重新录制'); return; }
  const old = String(el.value || '').trim();
  el.value = old ? old + '\n' + text : text;
  if (target.type === 'main') {
    updateDraft(el.value);
    el.focus();
  } else if (target.type === 'followup') {
    updateFollowupAnswer(target.index, el.value);
    el.focus();
  }
}

function speakText(text) {
  const value = String(text || '').trim();
  if (!value) return;
  if (!('speechSynthesis' in window) || !window.SpeechSynthesisUtterance) {
    toast('当前浏览器不支持语音朗读，请直接阅读题干');
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(value);
    utter.lang = 'zh-CN';
    utter.rate = 0.95;
    utter.pitch = 1;
    const voices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
    const zh = voices.find(v => /zh|chinese|中文/i.test((v.lang || '') + ' ' + (v.name || '')));
    if (zh) utter.voice = zh;
    utter.onend = () => { TTS_UTTERANCE = null; };
    TTS_UTTERANCE = utter;
    window.speechSynthesis.speak(utter);
  } catch (err) {
    toast('朗读失败：' + err.message);
  }
}

function stopSpeak() {
  TTS_UTTERANCE = null;
  try { if ('speechSynthesis' in window) window.speechSynthesis.cancel(); } catch (e) {}
}

function speakCurrentQuestion() {
  if (!SESS) return;
  const q = curQ();
  if (q) speakText(q.question);
}

function speakFollowup(i) {
  if (!SESS) return;
  const e = curEntry(curQ());
  const f = e && e.followups ? e.followups[i] : null;
  if (f) speakText(f.question);
}

window.addEventListener('beforeunload', () => {
  try { if (VOICE.recording) stopVoiceAnswer(true); } catch (e) {}
  stopVoiceStream();
  stopSpeak();
});

function setFollowupLimit(value) {
  if (!SESS) return;
  SESS.followupLimit = normalizeFollowupLimit(value);
  try { localStorage.setItem(FU_LIMIT_KEY, String(SESS.followupLimit)); } catch (e) {}
  renderQuestion();
}
async function loadQuestionFollowups(q, e) {
  if (!SESS || !q || !e || e.followupsLoaded || e.followupsLoading) return;
  e.followupsLoading = true;
  try {
    const d = await api(`/questions/${encodeURIComponent(q.id)}/thread?session_id=${encodeURIComponent(SESS.id)}&scope=session`);
    const known = new Set(e.followups.map(x => x.id));
    (d.followups || []).forEach(f => {
      if (known.has(f.id)) return;
      e.followups.push({
        id: f.id, question: followupText(f.question), answer: f.answer || '',
        saved: !!f.answer, savedAt: f.answer_at || '', savedText: (f.answer || '').trim(),
      });
    });
    e.followupsLoaded = true;
  } catch (err) {
    e.followupsLoaded = true;
  } finally {
    e.followupsLoading = false;
    if (SESS && curQ() && curQ().id === q.id) renderQuestion();
  }
}
function updateFollowupAnswer(i, value) {
  if (!SESS) return;
  const e = curEntry(curQ());
  const f = e.followups[i];
  if (!f) return;
  f.answer = value;
  f.saved = false;
  const st = $('#fuSaved' + i);
  if (st) st.textContent = value.trim() ? '未保存' : '';
}
async function saveFollowupAnswer(i, silent = false, entry = null) {
  if (!SESS) return false;
  const e = entry || curEntry(curQ());
  const f = e && e.followups ? e.followups[i] : null;
  if (!f || !f.id) return false;
  const text = (f.answer || '').trim();
  if (!text) return false;
  const isCurrent = !entry || (curQ() && e === curEntry(curQ()));
  const st = isCurrent ? $('#fuSaved' + i) : null;
  if (st) st.textContent = '保存中…';
  try {
    await api('/ai/followup/answer', { method: 'POST', body: {
      session_id: SESS.id, question_id: f.id, text: text.slice(0, 4000),
    }});
    f.saved = true;
    f.savedText = text;
    if (st) st.textContent = '已保存';
    return true;
  } catch (err) {
    if (st) st.textContent = '保存失败';
    if (!silent) toast('追问回答保存失败：' + err.message);
    return false;
  }
}
async function saveAllFollowups(e, silent = false) {
  if (!SESS || !e || !Array.isArray(e.followups)) return;
  for (let i = 0; i < e.followups.length; i++) {
    const f = e.followups[i];
    if (f.answer && f.answer.trim() && (!f.saved || f.answer.trim() !== (f.savedText || ''))) {
      const ok = await saveFollowupAnswer(i, true, e);
      if (ok) f.savedText = f.answer.trim();
    }
  }
  if (!silent && e.followups.some(f => f.answer && f.answer.trim() && !f.saved)) {
    toast('部分追问回答未保存，请检查网络后重试');
  }
}
async function saveEveryFollowup(silent = true) {
  if (!SESS) return;
  // 提交前把所有题目的追问草稿都补存一次，避免用户切题后遗漏。
  for (const q of SESS.qs) {
    const e = SESS.entries[q.id];
    if (e && Array.isArray(e.followups)) await saveAllFollowups(e, silent);
  }
}

async function askAIFollowup() {
  if (!SESS || SESS.mode !== 'real') return;
  if (!AUTH.authenticated) { toast('登录后才能使用 AI 面试官追问'); return; }
  const q = curQ();
  const e = curEntry(q);
  const limit = normalizeFollowupLimit(SESS.followupLimit || 5);
  if (e.followups.length >= limit) {
    toast(`本题已达到追问上限（${limit} 条），可调高上限或结束本题`);
    return;
  }
  const answer = q.type === 'k'
    ? (e.text || '').trim()
    : e.picked.map(i => (q.options[i] || '')).join('；');
  if (!answer) { toast('先写下作答要点或选择选项，再请面试官追问'); return; }
  const btn = $('#followupBtn');
  if (btn) { btn.disabled = true; btn.textContent = '面试官思考中…'; }
  try {
    const d = await api('/ai/followup', {
      method: 'POST',
      body: { question: q.question, answer: answer.slice(0, 3000), module: modName(q.module),
        parent_id: q.id, session_id: SESS.id, limit: limit,
        resume: (SESS.cfg && SESS.cfg.resume) || '' },
    });
    e.followups.push({
      id: d.id || '', question: followupText(d.followup), answer: '', saved: false,
    });
    e.followupsLoaded = true;
    renderQuestion();
  } catch (err) {
    toast('AI 追问失败：' + err.message);
    if (btn) {
      btn.disabled = false;
      btn.textContent = e.followups.length >= limit ? `已达 ${limit} 条上限` : '请面试官追问';
    }
  }
}

function renderQuestion() {
  if (!SESS) return;
  const q = curQ();
  const e = curEntry(q);
  const total = SESS.total;
  const done = savedCount();
  const pct = Math.round((done / total) * 100);
  const last = SESS.idx === total - 1;
  const practice = SESS.mode === 'practice';
  const real = SESS.mode === 'real';

  let body = '';
  if (q.type === 'k') {
    body += `<div class="voice-box">
      <div class="voice-head"><b>语音作答</b><span>录音发送到服务端转写，只保存文字；可修改后再提交</span></div>
      <div class="voice-row">
        <button class="btn ghost mini" id="voiceStartBtn" type="button" onclick="toggleVoiceAnswer('main',-1)">开始语音作答</button>
        <button class="btn plain mini" type="button" onclick="cancelVoiceAnswer()">取消录音</button>
        <span class="voice-status" id="voiceStatus">未录音</span>
        <span class="voice-timer" id="voiceTimer">00:00</span>
      </div>
      <div class="voice-hint">第一次使用需允许麦克风权限；单段最长 2 分钟。转写结果只是草稿，请核对后再保存。</div>
    </div>
    <textarea id="ansBox" placeholder="写下你的思路：先结论，再依据，最后处置与验证。语音作答后可在下方核对转写文字。" oninput="updateDraft(this.value)">${esc(e.text)}</textarea>
      <div class="self">
        <span class="self-label">${real ? '自评（仅作对照，最终以 AI 评分为准）：' : '不看参考答案，先自评：'}</span>
        <button class="${e.self === 'none' ? 'on' : ''}" onclick="setSelf('none')">没答到要点</button>
        <button class="${e.self === 'part' ? 'on' : ''}" onclick="setSelf('part')">答出一部分</button>
        <button class="${e.self === 'full' ? 'on' : ''}" onclick="setSelf('full')">基本完整</button>
      </div>
      <div class="no-reveal"><b>${real ? '自评只作对照' : '先自评，不看答案'}</b><span>${real ? '提交后 AI 会依据你的实际作答客观评分；参考答案、AI 评语与追问复盘统一在报告里展示。' : '参考要点只在最终确认提交后的报告里统一展示，避免自评被答案带偏。'}</span></div>`;
  } else {
    body = `<div class="opts">${q.options.map((t, i) => {
      const cls = 'opt' + (e.picked.includes(i) ? ' sel' : '');
      return `<button class="${cls}" onclick="pick(${i})"><span class="key">${LETTERS[i]}</span><span>${esc(t)}</span></button>`;
    }).join('')}</div>`;
  }

  if (real) loadQuestionFollowups(q, e);
  const fuList = Array.isArray(e.followups) ? e.followups : [];
  const fuLimit = normalizeFollowupLimit(SESS.followupLimit || 5);
  const fuReached = fuList.length >= fuLimit;
  const fuItems = fuList.map((f, i) => `<div class="fu-item">
      <div class="fu-item-head">
        <span class="fu-index">追问 ${i + 1}</span>
        <span class="fu-state" id="fuSaved${i}">${f.saved ? '已保存' : (f.answer ? '未保存' : '')}</span>
      </div>
      <div class="fu-question">${esc(f.question || '（AI 未返回内容，请重试）')}</div>
      <div class="fu-voice-row">
        <button class="btn ghost mini" id="fuVoiceBtn${i}" type="button" onclick="toggleVoiceAnswer('followup',${i})">语音回答</button>
        <span class="voice-status" id="fuVoiceState${i}">未录音</span>
        <button class="btn plain mini" type="button" onclick="speakFollowup(${i})">朗读追问</button>
      </div>
      <textarea class="fu-answer" id="fuAnswer${i}" rows="3" maxlength="4000"
        placeholder="针对这条追问写下回答，失焦或保存主答案时自动入库…"
        oninput="updateFollowupAnswer(${i}, this.value)"
        onblur="saveFollowupAnswer(${i}, true)">${esc(f.answer || '')}</textarea>
    </div>`).join('');
  const followupHtml = real ? `<div class="followup-box">
      <div class="fu-head">
        <span class="fu-ai-badge">AI 面试官</span>
        <b>逐条追问</b>
        <span class="fu-count">${fuList.length} / ${fuLimit} 条</span>
        <label class="fu-limit">上限
          <input type="number" min="1" max="20" value="${fuLimit}" aria-label="本题追问上限"
            onchange="setFollowupLimit(this.value)"> 条
        </label>
        <button class="btn ghost mini" id="followupBtn" type="button" onclick="askAIFollowup()"
          ${fuReached ? 'disabled' : ''}>${fuReached ? `已达 ${fuLimit} 条上限` : (fuList.length ? '再追问一条' : '请面试官追问')}</button>
      </div>
      <div class="fu-tip">每条追问独立作答、独立保存；追问会作为子题写入题库，可在题库中沿原题逐条查看。上限默认 5 条，可调 1–20 条。</div>
      ${e.followupsLoading && !fuList.length ? '<div class="fu-empty">正在读取本题的追问记录…</div>' : ''}
      ${fuItems || (e.followupsLoading ? '' : '<div class="fu-empty">还没有追问。先完成当前作答，再让面试官顺着你的回答继续深挖。</div>')}
    </div>` : '';

  const navHtml = SESS.qs.map((item, i) => {
    const x = SESS.entries[item.id];
    let cls = 'qnum';
    if (i === SESS.idx) cls += ' cur';
    else if (x.saved) cls += ' done';
    else if (hasAnyInput(x)) cls += ' draft';
    const tip = (x.saved ? '已保存 · ' : (hasAnyInput(x) ? '未保存 · ' : '未作答 · ')) + item.question.slice(0, 46);
    return `<button class="${cls}" type="button" title="${esc(tip)}" onclick="goQuestion(${i})">${i + 1}</button>`;
  }).join('');

  let foot = '';
  if (q.type === 'k') {
    foot = `<button class="btn primary" onclick="saveAndNext()" ${SESS.saving ? 'disabled' : ''}>${SESS.saving ? '保存中…' : (last ? '保存答案' : '保存并下一题')}</button>
      <button class="btn ghost" onclick="saveCurrent(false)">只保存</button>`;
  } else {
    foot = `<button class="btn primary" onclick="saveAndNext()" ${SESS.saving ? 'disabled' : ''}>${SESS.saving ? '保存中…' : (last ? '保存答案' : '保存并下一题')}</button>
      <button class="btn ghost" onclick="saveCurrent(false)">只保存</button>`;
  }

  $('#sessionBody').innerHTML = `
    <div class="shead">
      <div class="idx">第 <b>${SESS.idx + 1}</b> / ${total} 题</div>
      <div class="prog"><i style="width:${pct}%"></i></div>
      <div class="timer" id="timerBox">用时 <b>00:00</b></div>
      <button class="btn plain" style="padding:6px 12px;font-size:12.5px" onclick="abandonSession()">结束</button>
    </div>
    <div class="panel qnav">
      <div class="qnav-head"><b>答题卡</b><span>已保存 ${done} / ${total} 题 · 点击题号可回看并修改</span></div>
      <div class="qnav-grid">${navHtml}</div>
    </div>
    <div class="panel qcard">
      <div class="qhead">
        <span class="pill acc">${esc(modName(q.module))}</span>
        <span class="pill">${levelText(q.level)}</span>
        <span class="pill">${q.type === 's' ? '单选' : (q.type === 'm' ? '多选' : '简答 / 场景')}</span>
        ${practice ? '<span class="pill war">练习模式 · 提交后统一复盘</span>' : (real ? `<span class="pill war">${SESS.cfg && SESS.cfg.resumeMode ? '简历深度面 · AI 可结合简历追问' : '真实模拟 · AI 面试官可追问'}</span>` : '<span class="pill">面试模式 · 提交后统一复盘</span>')}
        ${e.saved ? '<span class="pill acc">本题已保存 · 可修改</span>' : '<span class="pill">本题未保存</span>'}
      </div>
      <div class="qtext">${esc(q.question)}</div>
      <div class="tts-row">
        <button class="btn ghost mini" type="button" onclick="speakCurrentQuestion()">朗读题目</button>
        <button class="btn plain mini" type="button" onclick="stopSpeak()">停止朗读</button>
      </div>
      ${body}
      ${followupHtml}
      <div class="qfoot">${foot}<span class="sp"></span>
        <button class="btn plain" onclick="goQuestion(${SESS.idx - 1})" ${SESS.idx === 0 ? 'disabled' : ''}>← 上一题</button>
        <button class="btn plain" onclick="goQuestion(${SESS.idx + 1})" ${last ? 'disabled' : ''}>下一题 →</button>
      </div>
      <div class="qfoot-note">${q.type === 'm' ? '多选需选全对才得分。' : (q.type === 'k' ? (real ? '简答题提交后由 AI 客观评分，自评只作对照。' : '简答先自评，参考要点在最终提交后展示。') : '')} 提交前不显示任何答案对错。</div>
    </div>
    <div class="panel submit-bar">
      <div><b>确认提交本轮</b><span>${SESS.cfg && SESS.cfg.mode === 'real' ? '提交后 AI 将逐题客观评分，自评只作对照；评分可能需要几十秒，请勿关闭页面。' : '提交后统一显示所有答案、对错与解析，并锁定本次作答。'}</span></div>
      <button class="btn primary" onclick="confirmSubmit()" ${SESS.finalizing ? 'disabled' : ''}>${SESS.finalizing ? (SESS.cfg && SESS.cfg.mode === 'real' ? 'AI 测评中…' : '提交中…') : '确认提交'}</button>
    </div>`;
  updateVoiceUI();
  setTimeout(() => {
    const box = $('#timerBox b');
    if (box && SESS) box.textContent = fmtDur(Math.floor((Date.now() - SESS.startedAt) / 1000));
  }, 0);
}

async function saveCurrent(silent) {
  if (!SESS || SESS.saving || SESS.finalizing) return false;
  const q = curQ();
  const e = curEntry(q);
  const problem = entryProblem(q, e);
  if (problem) {
    if (!silent) toast(problem);
    return false;
  }
  SESS.saving = true;
  try {
    await saveAllFollowups(e, true);
    const body = q.type === 'k'
      ? { question_id: q.id, picked: [], self_assessment: e.self, text: e.text }
      : { question_id: q.id, picked: e.picked };
    await api('/sessions/' + SESS.id + '/answers', { method: 'POST', body });
    e.saved = true;
    if (!silent) toast('已保存，可继续修改');
    return true;
  } catch (err) {
    toast(err.message);
    return false;
  } finally {
    SESS.saving = false;
    if (!silent) renderQuestion();
  }
}

async function saveAndNext() {
  if (!SESS) return;
  if (VOICE.uploading) { toast('语音正在转写，请稍候再保存'); return; }
  if (VOICE.recording) { toast('请先停止并转写语音，或取消录音后再保存'); return; }
  stopSpeak();
  const q = curQ();
  const problem = entryProblem(q, curEntry(q));
  if (problem) { toast(problem); return; }
  if (!(await saveCurrent(true))) return;
  if (SESS.idx + 1 >= SESS.total) {
    toast('最后一题已保存，请点击“确认提交”查看全部答案');
    renderQuestion();
    return;
  }
  SESS.idx += 1;
  renderQuestion();
}

async function goQuestion(i) {
  if (!SESS || SESS.finalizing || i < 0 || i >= SESS.total || i === SESS.idx) return;
  if (VOICE.recording) cancelVoiceAnswer();
  if (VOICE.uploading) { toast('语音正在转写，请稍候再切题'); return; }
  stopSpeak();
  const e = curEntry();
  if (!e.saved && hasAnyInput(e)) {
    // 未填完整也允许先去看别的题，内容保留在本地；最终提交前会统一校验。
    if (!entryProblem(curQ(), e) && !(await saveCurrent(true))) return;
  }
  SESS.idx = i;
  renderQuestion();
}

async function confirmSubmit() {
  if (!SESS || SESS.finalizing) return;
  if (VOICE.uploading) { toast('语音正在转写，请稍候再提交'); return; }
  if (VOICE.recording) { toast('请先停止并转写当前录音，或取消录音后再提交'); return; }
  stopSpeak();
  const q = curQ();
  const e = curEntry(q);
  const problem = entryProblem(q, e);
  if (problem) { toast('当前题目还没完成：' + problem); return; }
  if (!e.saved && !(await saveCurrent(true))) return;
  const done = savedCount();
  if (done < SESS.total) {
    toast(`还有 ${SESS.total - done} 题未保存，请在答题卡里完成后再提交`);
    return;
  }
  await saveEveryFollowup(true);
  const realMode = SESS.cfg && SESS.cfg.mode === 'real';
  const confirmMsg = realMode
    ? '提交后将由 AI 对你的所有回答做客观评分，自评仅作对照；AI 测评可能需要几十秒，提交后不能再修改。'
    : '提交后将统一显示全部答案、对错与解析，并锁定本次作答，不能再修改。';
  if (!(await askConfirm(`提交本轮 ${SESS.total} 题？`, confirmMsg, { confirmText: realMode ? '提交并 AI 测评' : '确认提交' }))) return;
  await finishSession();
}

async function finishSession() {
  if (!SESS) return;
  SESS.finalizing = true;
  try {
    // 提交是最后一道关口，先把所有题目的追问草稿补存，避免只保存当前题。
    await saveEveryFollowup(true);
    const data = await api('/sessions/' + SESS.id + '/finish', { method: 'POST' });
    REPORT = data;
    REPORT_BACK = 'home';
    try {
      sessionStorage.setItem('ci_report', JSON.stringify({ report: data, back: 'home', cfg: SESS.cfg }));
      sessionStorage.removeItem('ci_session');
    } catch (e) {}
    if (SESS.timer) clearInterval(SESS.timer);
    goPage('report', { sid: SESS.id });
  } catch (e) {
    SESS.finalizing = false;
    toast(e.message);
    renderQuestion();
  }
}

async function abandonSession() {
  if (!(await askConfirm('结束本轮？', '未完成的会话不会计入面试记录，已填写的内容仍保留在本次页面。', { confirmText: '结束本轮' }))) return;
  if (SESS && SESS.timer) clearInterval(SESS.timer);
  SESS = null;
  try { sessionStorage.removeItem('ci_session'); } catch (e) {}
  goPage('home');
}

/* ---------- 报告 ---------- */
function renderReport() {
  const d = REPORT;
  if (!d) return;
  const s = d.session;
  const missed = d.missed || [];
  const rows = (d.by_module || []).map(m => {
    const p = m.accuracy;
    const color = p >= 80 ? 'var(--ok)' : (p >= 60 ? 'var(--warn)' : 'var(--bad)');
    return `<tr><td>${esc(m.name)}</td><td>${m.total} 题</td><td>${m.score} 分${s.mode === 'real' ? ' / ' + m.total : ''}</td>
      <td style="width:170px"><div class="mini-bar"><i class="${p < 60 ? 'low' : ''}" style="width:${p}%"></i></div></td>
      <td style="width:54px;color:${color}">${p}%</td></tr>`;
  }).join('');

  const items = (d.items && d.items.length) ? d.items : missed;
  const isReal = s.mode === 'real';
  const ai = d.ai_evaluation || {};
  const countedTotal = items.reduce((sum, q) => sum + (q.counted === false ? 0 : Number(q.counted_score != null ? q.counted_score : q.score || 0)), 0);
  const displayScore = isReal && s.total ? Math.round(countedTotal / s.total * 100) : Number(s.score || 0);
  const correctCount = items.filter(q => (isReal ? q.counted !== false : true) && q.correct).length;
  const wrongCount = items.filter(q => (isReal ? q.counted !== false : true) && !q.correct).length;
  const pendingCount = items.filter(q => isReal && q.counted === false).length;
  const answerHtml = items.map(q => {
    const score = Number(q.score || 0);
    const state = q.correct ? 'ok' : (score > 0 ? 'part' : 'bad');
    const pendingAi = isReal && q.counted === false;
    const stateLabel = pendingAi
      ? '自评参考 · 未计分'
      : (q.correct
        ? (isReal ? (score >= 0.85 ? '表现优秀' : '基本合格') : '答对')
        : (isReal ? '待提升' : (score > 0 ? '部分掌握' : '答错')));
    const scorePill = !isReal
      ? '得分 ' + (Number.isInteger(score) ? score : score.toFixed(1))
      : (q.scored_by === 'ai' ? 'AI 评分 ' + Math.round(score * 100)
        : (q.scored_by === 'auto' ? '标准答案判分 ' + Math.round(score * 100)
          : '自评参考 ' + Math.round(score * 100) + ' · 不计分'));
    let ans = '';
    if (q.type === 's') ans = LETTERS[q.answer[0]] + '. ' + esc(q.options[q.answer[0]] || '');
    else if (q.type === 'm') ans = q.answer.map(i => LETTERS[i]).join('、') + ' ' + q.answer.map(i => esc(q.options[i] || '')).join(' / ');
    else {
      const ref = (q.reference_answer || '').trim();
      ans = ref ? esc(ref) : '参考要点：' + (q.keypoints || []).map(esc).join('；');
    }
    let yours = '';
    if (q.type === 'k') {
      const selfLabel = { full: '自评：基本完整', part: '自评：答出一部分', none: '自评：没答到要点' }[q.self_assessment] || '未自评';
      yours = `<span class="self-note">${selfLabel}</span><div class="yours-text">${q.text ? esc(q.text) : '（未作答）'}</div>`;
    } else {
      const picked = Array.isArray(q.picked) ? q.picked : [];
      yours = picked.length ? picked.map(i => LETTERS[i] + '. ' + esc(q.options[i] || '')).join('；') : '未作答';
    }
    let aiBlock = '';
    if (isReal && q.scored_by === 'ai') {
      aiBlock = `<div class="ai-eval">
        <div class="ai-eval-head"><b>AI 客观评分</b><strong>${Math.round(score * 100)}<small>/100</small></strong></div>
        ${q.ai_comment ? `<p>${esc(q.ai_comment)}</p>` : '<p class="muted">AI 未给出评语</p>'}
      </div>`;
    } else if (isReal && q.scored_by === 'auto') {
      aiBlock = `<div class="ai-eval auto"><b>标准答案判分</b><p>客观题由系统按标准答案判分，结果稳定可复核；主观题才进入 AI 评分。</p></div>`;
    }
    const fus = Array.isArray(q.followups) ? q.followups : [];
    const fuBlock = fus.length ? `<div class="followup-review">
      <div class="fu-review-head"><b>AI 追问与回答</b><span>${fus.length} 条追问 · ${fus.filter(f => f.answered).length} 条已回答</span></div>
      ${fus.map((f, i) => `<div class="fu-review-item">
        <div class="fu-review-q"><span>追问 ${i + 1}</span>${esc(f.question)}</div>
        <div class="fu-review-a"><b>你的回答</b>${f.answered ? esc(f.answer) : '<em>未作答</em>'}</div>
        ${f.ai_score != null ? `<div class="fu-review-score"><b>AI 评分 ${Math.round(Number(f.ai_score) * 100)}/100</b>${f.ai_comment ? '<span>' + esc(f.ai_comment) + '</span>' : ''}</div>`
          : `<div class="fu-review-score muted">${f.answered ? '本条追问未获得 AI 评分' : '未作答，未评分'}</div>`}
      </div>`).join('')}
    </div>` : '';
    return `<div class="miss-item ${state}" data-state="${pendingAi ? 'pending' : state}" data-module="${esc(q.module)}">
      <div class="miss-top"><span class="miss-badge ${state}">${stateLabel}</span><span class="pill">${esc(modName(q.module))}</span><span class="pill">${q.type === 's' ? '单选' : (q.type === 'm' ? '多选' : '简答')}</span><span class="pill">${scorePill}</span></div>
      <div class="q">${esc(q.question)}</div>
      <div class="your-ans ${state}"><b>你的作答</b>：${yours}</div>
      ${aiBlock}
      ${fuBlock}
      <div class="ans"><b>${isReal ? '参考答案' : '正确答案'}</b>：${ans}${q.explain ? '<br>' + esc(q.explain) : ''}</div>
    </div>`;
  }).join('');

  const tips = (d.advice && d.advice.tips) || [];
  const aiStatus = isReal ? (ai.status || 'none') : '';
  const pendingReport = isReal && aiStatus === 'none' && pendingCount > 0 && countedTotal === 0;
  const noAiJudgement = isReal && aiStatus !== 'ok' && aiStatus !== 'auto';
  const advice = tips.length
    ? `<div class="advice"><b>补强建议</b><br>薄弱模块：${(d.advice.weak || []).map(esc).join('、')}。建议先读对应速查卡，再专项练 10 题；连续两次正确率过 80% 再回混合模式。
        <div class="rec-list" style="margin-top:10px">${tips.map(t => `<span>【${esc(t.module)}】${esc(t.tip)}</span>`).join('')}</div></div>`
    : (noAiJudgement
      ? `<div class="advice warn"><b>本轮主观题暂无 AI 客观结论</b><br>AI 评分未生效时，自评不参与总分；建议点击“重新 AI 评分”或检查 AI 配置后重测。</div>`
      : `<div class="advice"><b>状态不错</b><br>本轮没有明显短板，可以试试中级题库或加大题量。</div>`);
  const scoreMethod = !isReal
    ? '简答题按自评折算（部分 0.6 分）'
    : (aiStatus === 'ok' ? `AI 客观评分${ai.model ? ' · ' + esc(ai.model) : ''} + 客观题标准答案判分`
      : (aiStatus === 'auto' ? '客观题按标准答案判分' : (aiStatus === 'fallback' ? '主观题未计分 · 自评仅供参考' : '历史报告未记录 AI 评分')));
  let aiBanner = '';
  if (isReal && aiStatus === 'ok') {
    const fuTotal = Number(ai.followup_total || 0);
    const fuAnswered = Number(ai.followup_answered || 0);
    aiBanner = `<div class="ai-report-banner ok">
      <div><b>AI 客观测评</b><span>模型 ${esc(ai.model || '—')} · 简答题 ${ai.scored || 0}/${ai.subjective || 0} 道已评分${fuTotal ? ` · 追问 ${fuAnswered} 条已回答` : ''}</span></div>
      ${ai.overall ? `<p>${esc(ai.overall)}</p>` : ''}
      <em>主观题以 AI 评分为准，客观题按标准答案判分；自评只作对照，不计入总分。</em>
    </div>`;
  } else if (isReal && aiStatus === 'fallback') {
    aiBanner = `<div class="ai-report-banner warn">
      <div><b>AI 客观评分未生效</b><span>主观题未计分，客观题仍按标准答案计分；自评仅供参考</span></div>
      <p>${esc(ai.message || 'AI 评分失败，请在设置页检查 AI 配置后重测。')}</p>
      <button class="btn ghost mini" type="button" onclick="rescoreReport()">重新 AI 评分</button>
    </div>`;
  } else if (isReal && aiStatus === 'auto') {
    aiBanner = `<div class="ai-report-banner ok"><div><b>标准答案判分</b><span>${esc(ai.message || '本轮均为客观题，已按标准答案判分。')}</span></div></div>`;
  } else if (isReal) {
    aiBanner = `<div class="ai-report-banner warn"><div><b>这是一轮旧报告</b><span>本轮结束时尚无 AI 客观评分记录，旧的自评分数不计入当前总分。</span></div>
      <p>可以重新调用 AI 对本轮主观题评分。</p>
      <button class="btn ghost mini" type="button" onclick="rescoreReport()">重新 AI 评分</button>
    </div>`;
  }

  $('#reportBody').innerHTML = `
    <div class="rep-page-head">
      <div>
        <span class="eyebrow">INTERVIEW REPORT</span>
        <h2>面试报告</h2>
        <p class="sub">${modeLabel(s.mode)} · ${s.total} 题 · 用时 ${fmtDur(s.used)}${isReal && aiStatus === 'none' ? ' · 旧报告未 AI 评分' : ''}</p>
      </div>
      <div class="rep-head-actions">
        <button class="btn plain mini" type="button" onclick="backFromReport()">${REPORT_BACK === 'records' ? '返回面试记录' : '返回首页'}</button>
        <button class="btn ghost mini" type="button" onclick="exportReport()">导出报告</button>
        <button class="btn primary mini" type="button" onclick="replay()">再来一轮</button>
      </div>
    </div>
    <div class="panel rep-overview">
      <div class="rep-score">
        <div class="ring" style="--deg:${pendingReport ? 0 : displayScore * 3.6}deg"><div class="val"><b${pendingReport ? ' class="pending"' : ''}>${pendingReport ? '待重评' : displayScore + '%'}</b><small>${pendingReport ? '旧报告未 AI 评分' : '综合得分'}</small></div></div>
        <div class="rep-score-note"><span>${scoreMethod}</span></div>
      </div>
      <div class="rep-kpis">
        <div><span>本轮题量</span><b>${s.total}<small>题</small></b></div>
        <div><span>答对</span><b>${correctCount}<small>题</small></b></div>
        <div><span>${isReal ? '待提升' : '未完全掌握'}</span><b>${wrongCount}<small>题</small></b></div>
        <div><span>用时</span><b>${fmtDur(s.used)}</b></div>
      </div>
    </div>
    <div class="panel rep-body">
      ${aiBanner}
      <div class="rep-section-head"><div><h2>本轮能力分布</h2><p class="sub">正确率低于 60% 的模块会进入补强建议</p></div></div>
      <table class="table rep-module-table">
        <thead><tr><th>模块</th><th>题量</th><th>得分</th><th>得分率</th><th></th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      ${advice}
    </div>
    ${items.length ? `<div class="panel missed" style="padding:24px 26px;margin-top:16px">
      <div class="missed-head"><h3>本轮答题详情（${items.length} 题）</h3><span>${isReal
        ? (pendingCount ? `已计分 ${items.length - pendingCount} 题 · 未计分 ${pendingCount} 题` : `合格 ${correctCount} 题 · 待提升 ${wrongCount} 题`)
        : `答对 ${correctCount} 题 · 未完全掌握 ${wrongCount} 题`}</span></div>
      <div class="missed-alert">${isReal ? (pendingCount ? '本轮有 ' + pendingCount + ' 道主观题未获得 AI 评分，未计入总分；下方自评分数仅供参考。' : '全部题目按作答顺序展示：简答题为 AI 客观评分，客观题按标准答案判分；自评仅作对照。') : (AUTH.authenticated ? '全部题目按作答顺序展示：绿色为答对，黄色为部分掌握，红色为答错。错题已同步进入错题本。' : '全部题目按作答顺序展示。本轮错题已按游客身份保存；登录后会自动归并到账号。')}</div>
      <div class="report-toolbar">
        <div class="report-filter-tabs">
          <button class="report-filter on" type="button" data-filter="all" onclick="setReportFilter('all')">全部 ${items.length} 题</button>
          <button class="report-filter" type="button" data-filter="wrong" onclick="setReportFilter('wrong')">只看待复习 ${wrongCount + pendingCount} 题</button>
        </div>
        <label class="report-module-filter">模块
          <select id="reportModule" onchange="applyReportFilter()">
            <option value="all">全部模块</option>
            ${[...new Set(items.map(q => q.module))].map(id => `<option value="${esc(id)}">${esc(modName(id))}</option>`).join('')}
          </select>
        </label>
        <span class="report-visible" id="reportVisible">当前显示 ${items.length} 题</span>
      </div>
      <div id="reportItems">${answerHtml}</div>
      <div class="empty" id="reportEmpty" hidden>当前筛选没有题目，换一个模块或切回“全部”。</div></div>` : ''}
    <div class="rep-actions">
      <button class="btn primary" onclick="replay()">再来一轮</button>
      <button class="btn ghost" onclick="openWrongFromReport()">${AUTH.authenticated ? '去错题本' : '登录并查看错题本'}</button>
      <button class="btn plain" onclick="backFromReport()">${REPORT_BACK === 'records' ? '返回面试记录' : '返回首页'}</button>
    </div>`;
  REPORT_FILTER = (wrongCount + pendingCount) ? 'wrong' : 'all';
  $$('.report-filter').forEach(b => b.classList.toggle('on', b.dataset.filter === REPORT_FILTER));
  applyReportFilter();
}

function setReportFilter(filter) {
  REPORT_FILTER = filter === 'wrong' ? 'wrong' : 'all';
  $$('.report-filter').forEach(b => b.classList.toggle('on', b.dataset.filter === REPORT_FILTER));
  applyReportFilter();
}
function applyReportFilter() {
  if (!REPORT) return;
  const module = ($('#reportModule') && $('#reportModule').value) || 'all';
  const cards = $$('#reportItems .miss-item');
  let visible = 0;
  cards.forEach(card => {
    const state = card.dataset.state || '';
    const mod = card.dataset.module || '';
    const wrong = state && state !== 'ok';
    const show = (REPORT_FILTER === 'all' || wrong) && (module === 'all' || mod === module);
    card.hidden = !show;
    if (show) visible++;
  });
  const visibleBox = $('#reportVisible');
  if (visibleBox) visibleBox.textContent = `当前显示 ${visible} / ${cards.length} 题`;
  const empty = $('#reportEmpty');
  if (empty) empty.hidden = visible > 0;
}
function openWrongFromReport() {
  if (AUTH.authenticated) { openWrong(); return; }
  showAuth('登录后自动导入本轮错题', 'wrong.html');
}
function exportReport() {
  const d = REPORT;
  if (!d || !d.session) { toast('报告尚未加载'); return; }
  const s = d.session;
  const items = d.items || d.missed || [];
  const ai = d.ai_evaluation || {};
  const line = [];
  line.push(`# 云运维面试舱 · 面试报告`);
  line.push('');
  line.push(`- 模式：${modeLabel(s.mode)}`);
  line.push(`- 得分：${s.score}%`);
  line.push(`- 题量：${s.total} 题`);
  line.push(`- 用时：${fmtDur(s.used)}`);
  line.push(`- 生成时间：${new Date().toLocaleString('zh-CN')}`);
  if (s.mode === 'real' && ai.model) line.push(`- AI 模型：${ai.model}`);
  line.push('');
  line.push('## 模块表现');
  line.push('');
  line.push('| 模块 | 题量 | 得分 | 得分率 |');
  line.push('| --- | ---: | ---: | ---: |');
  (d.by_module || []).forEach(m => line.push(`| ${m.name} | ${m.total} | ${m.score} | ${m.accuracy}% |`));
  line.push('');
  line.push('## 答题详情');
  items.forEach((q, i) => {
    const state = q.correct ? '答对' : (Number(q.score || 0) > 0 ? '部分掌握' : '答错');
    line.push('');
    line.push(`### ${i + 1}. [${state}] ${modName(q.module)} · ${q.type === 's' ? '单选' : (q.type === 'm' ? '多选' : '简答')}`);
    line.push('');
    line.push(`**题目**：${q.question}`);
    let mine = '未作答';
    if (q.type === 'k') mine = q.text || '未作答';
    else if (Array.isArray(q.picked) && q.picked.length) mine = q.picked.map(n => LETTERS[n] + '. ' + (q.options[n] || '')).join('；');
    line.push('');
    line.push(`**我的作答**：${mine}`);
    let ans = '';
    if (q.type === 's') ans = LETTERS[q.answer[0]] + '. ' + (q.options[q.answer[0]] || '');
    else if (q.type === 'm') ans = q.answer.map(n => LETTERS[n]).join('、') + ' ' + q.answer.map(n => q.options[n] || '').join(' / ');
    else ans = (q.reference_answer || '').trim() || ('参考要点：' + (q.keypoints || []).join('；'));
    line.push(`**参考答案**：${ans}`);
    if (q.explain) line.push(`**解析**：${q.explain}`);
    if (q.ai_comment) line.push(`**AI 评语**：${q.ai_comment}`);
  });
  const blob = new Blob([line.join('\n')], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `面试报告-${s.id}-${new Date().toISOString().slice(0, 10)}.md`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast('报告已导出为 Markdown');
}

async function rescoreReport() {
  const s = REPORT && REPORT.session;
  if (!s || !s.id) return;
  if (!AI_CFG.configured) {
    toast('请先在账号设置中配置 AI 接口');
    goPage('settings');
    return;
  }
  toast('正在重新调用 AI 评分，请稍候…');
  try {
    const data = await api('/sessions/' + encodeURIComponent(s.id) + '/rescore', { method: 'POST', body: {} });
    REPORT = data;
    renderReport();
    toast('AI 重新评分完成');
  } catch (e) {
    toast('重新评分失败：' + e.message);
  }
}

function reportPageInit() {
  const sid = qsParam('sid');
  const back = qsParam('back');
  let saved = null;
  try { saved = JSON.parse(sessionStorage.getItem('ci_report') || 'null'); } catch (e) {}
  if (saved && saved.report && (!sid || saved.report.session.id === sid)) {
    REPORT = saved.report;
    REPORT_BACK = saved.back || back || 'home';
    renderReport();
    return;
  }
  if (!sid) { toast('缺少报告编号'); goPage('home'); return; }
  if (!AUTH.authenticated && !guestMode()) { showAuth('登录后查看历史报告'); return; }
  api('/sessions/' + encodeURIComponent(sid) + '/report').then(data => {
    REPORT = data;
    REPORT_BACK = back === 'records' ? 'records' : 'home';
    renderReport();
  }).catch(e => { toast(e.message); goPage(guestMode() ? 'home' : 'records'); });
}

function replay() {
  if (SESS && SESS.cfg) {
    CFG = { ...SESS.cfg };
    startSession();
    return;
  }
  let saved = null;
  try { saved = JSON.parse(sessionStorage.getItem('ci_report') || 'null'); } catch (e) {}
  const cfg = saved && saved.cfg ? saved.cfg : null;
  if (cfg) {
    try { sessionStorage.setItem('ci_setup_cfg', JSON.stringify(cfg)); } catch (e) {}
    goPage('setup');
  } else {
    goPage('setup');
  }
}
function backFromReport() {
  if (REPORT_BACK === 'records') {
    REPORT_BACK = 'home';
    openRecords();
  } else {
    goHome();
  }
}
function goHome() {
  REPORT_BACK = 'home';
  location.href = 'index.html';
}

/* ---------- 错题本 ---------- */
let WRONG_N = 0;
function renderWrongAnalysis(a) {
  const box = $('#wrongAnalysis');
  if (!box) return;
  if (!a || !a.count) {
    box.innerHTML = '<div class="panel wrong-summary"><div><b>易错知识点</b><span>还没有错题。完成练习并确认提交后，这里会自动归因并提取知识点。</span></div></div>';
    const cnt = $('#wrongKpCount');
    if (cnt) cnt.textContent = '暂无错题知识点';
    return;
  }
  const typeChips = ['s', 'm', 'k'].map(k => {
    const n = (a.by_type && a.by_type[k]) || 0;
    if (!n) return '';
    return `<span class="type-chip t-${k}">${esc(a.type_labels[k])}<b>${n}</b></span>`;
  }).join('');
  const mods = (a.by_module || []).slice(0, 5).map(m =>
    `<button class="kp-mod" onclick="practiceModule('${m.id}')"><b>${esc(m.name)}</b><span>${m.count} 道错题</span></button>`
  ).join('');
  const points = (a.knowledge_points || []).slice(0, 12).map((p, i) => {
    const explain = (p.explain || (p.keypoints || []).slice(0, 2).join('；') || '').slice(0, 180);
    const qid = (p.ids && p.ids[0]) || '';
    return `<div class="kp-card">
      <div class="kp-head"><span class="kp-index">${String(i + 1).padStart(2, '0')}</span>
        <span class="kp-tag">${esc(p.module_name)}</span>
        <span class="kp-count">${p.count} 次</span></div>
      <h1>${esc(p.point)}</h1>
      <p>${esc(explain)}</p>
      <div class="kp-foot"><span>${(p.types || []).map(esc).join(' · ')}</span>
        ${qid ? `<button class="btn plain mini" onclick="startSession(['${qid}'])">练这题</button>` : ''}</div>
    </div>`;
  }).join('');
  box.innerHTML = `<div class="panel wrong-summary">
    <div class="ws-top"><div><b>错题归因概览</b><span>按错误题型、模块与知识点聚类，次数越多越优先复习</span></div>
      <div class="type-row">${typeChips}</div></div>
    <div class="kp-mods">${mods}</div>
  </div>
  <div class="sec-title"><h3>高频易错知识点</h3><p>共 ${(a.knowledge_points || []).length} 条 · 每条都附错题来源与入口</p></div>
  <div class="kp-grid">${points}</div>`;
  const cnt = $('#wrongKpCount');
  if (cnt) cnt.textContent = `按 ${a.count} 道错题聚合出 ${(a.knowledge_points || []).length} 条知识点`;
}
function practiceModule(id) {
  openSetup('practice', id);
}
function renderWrongHome() {
  const box = $('#wrongHome');
  if (!box) return;
  const d = WRONG_CACHE || { count: 0, items: [], by_type: {} };
  const a = WRONG_ANALYSIS || { count: 0, by_type: {}, knowledge_points: [] };
  const labels = a.type_labels || { s: '单选', m: '多选', k: '简答' };
  const typeBits = ['s', 'm', 'k'].filter(k => (a.by_type || {})[k]).map(k =>
    `<span class="type-chip t-${k}">${esc(labels[k])}<b>${a.by_type[k]}</b></span>`).join('');
  const kpCount = (a.knowledge_points || []).length;
  box.innerHTML = `
    <button class="panel entry-card" type="button" onclick="openWrongDetail()">
      <span class="entry-icon">错</span>
      <span class="entry-body">
        <span class="entry-kicker">待复习题目</span>
        <h4>错题本 <em>${d.count} 题</em></h4>
        <p>${d.count ? '查看错题、参考答案与解析，支持多选批量练习或移出已掌握题目。' : '暂时没有错题。完成一轮练习并确认提交后，错题会自动收进来。'}</p>
        <span class="entry-meta">${typeBits || '<span class="muted">按题型分布展示</span>'}</span>
      </span>
      <span class="entry-arrow">→</span>
    </button>
    <button class="panel entry-card" type="button" onclick="openWrongKp()">
      <span class="entry-icon">点</span>
      <span class="entry-body">
        <span class="entry-kicker">错题归因</span>
        <h4>易错知识点 <em>${kpCount} 条</em></h4>
        <p>${a.count ? '统计错得最多的题型与知识点，生成优先复习清单。' : '有错题后，会按题型和知识点聚类，指出最该补的部分。'}</p>
        <span class="entry-meta">${a.count ? esc((a.by_type && (a.by_type.s || 0) >= (a.by_type.m || 0) ? '单选错题最多' : '多选/简答错题最多')) : '等待第一批错题'}</span>
      </span>
      <span class="entry-arrow">→</span>
    </button>
    ${d.items && d.items.length ? `<div class="panel wrong-recent">
      <div class="wrong-recent-head"><div><b>最近错题</b><span>先看最近 3 道，点开可直接复盘</span></div>
        <button class="btn plain mini" type="button" onclick="openWrongDetail()">查看全部 ${d.count} 题 →</button></div>
      ${d.items.slice(0, 3).map(q => `<button class="wrong-recent-item" type="button" onclick="openWrongDetail()">
        <span class="pill">${esc(modName(q.module))}</span>
        <span class="wrong-recent-q">${esc(q.question)}</span>
        <span class="wrong-recent-time">${esc(String(q.created_at || '').slice(0, 10))}</span>
      </button>`).join('')}
    </div>` : ''}`;
}
async function openWrong() {
  if (!AUTH.authenticated) return showAuth('登录后查看错题本与易错知识点');
  if (VIEW !== 'wrong') { goPage('wrong'); return; }
  $('#wrongHome').innerHTML = '<div class="loading">统计错题中…</div>';
  try {
    const [data, analysis] = await Promise.all([api('/wrong'), api('/wrong/analysis')]);
    WRONG_CACHE = data;
    WRONG_ANALYSIS = analysis;
    WRONG_N = data.count || 0;
    $('#wrongCount').textContent = data.count ? `共 ${data.count} 题待复习 · 选择要查看的内容` : '当前没有待复习错题';
    renderWrongHome();
  } catch (e) {
    $('#wrongHome').innerHTML = `<div class="empty">加载失败：${esc(e.message)}</div>`;
  }
}
function renderWrongFilters(categories) {
  const box = $('#wrongFilters');
  if (!box) return;
  const c = categories || { modules: [], types: {} };
  const mods = [{ id: 'all', name: '全部模块', count: Object.values(c.types || {}).reduce((a, b) => a + Number(b || 0), 0) }]
    .concat(c.modules || []);
  const typeDefs = [{ id: 'all', name: '全部题型' }, { id: 's', name: '单选' }, { id: 'm', name: '多选' }, { id: 'k', name: '简答' }];
  box.innerHTML = `<div class="wf-row"><em>模块</em><div class="chips">${mods.map(m =>
    `<button class="chip mini-chip ${WRONG_FILTER.module === m.id ? 'on' : ''}" type="button" onclick="setWrongFilter('module','${m.id}')">${esc(m.name)}<i>${m.count || 0}</i></button>`).join('')}</div></div>
    <div class="wf-row"><em>题型</em><div class="chips">${typeDefs.map(t => {
      const n = t.id === 'all' ? (c.types ? Object.values(c.types).reduce((a, b) => a + Number(b || 0), 0) : 0) : (c.types?.[t.id] || 0);
      return `<button class="chip mini-chip ${WRONG_FILTER.type === t.id ? 'on' : ''}" type="button" onclick="setWrongFilter('type','${t.id}')">${t.name}<i>${n}</i></button>`;
    }).join('')}</div></div>`;
}
function setWrongFilter(key, value) {
  WRONG_FILTER[key] = value;
  WRONG_SELECT.clear();
  if (PAGER_STATE.wrong) PAGER_STATE.wrong.page = 1;
  openWrongDetail(true);
}
async function openWrongDetail(reset = false) {
  if (!AUTH.authenticated) return showAuth('登录后查看错题本');
  if (VIEW !== 'wrong-detail') { goPage('wrong-detail'); return; }
  if (reset && PAGER_STATE.wrong) PAGER_STATE.wrong.page = 1;
  const page = (PAGER_STATE.wrong && PAGER_STATE.wrong.page) || 1;
  $('#wrongBody').innerHTML = '<div class="loading">加载错题中…</div>';
  try {
    const qs = `?module=${encodeURIComponent(WRONG_FILTER.module)}&type=${encodeURIComponent(WRONG_FILTER.type)}&page=${page}&page_size=${pageSize('wrong')}`;
    const data = await api('/wrong' + qs);
    WRONG_CACHE = data;
    WRONG_N = data.all_count || data.count || 0;
    $('#wrongDetailCount').textContent = data.count
      ? `共 ${data.all_count} 题待复习 · 当前筛选 ${data.count} 题 · 第 ${data.page}/${data.total_pages} 页`
      : (data.all_count ? `共 ${data.all_count} 题待复习 · 当前筛选无匹配` : '当前没有待复习错题');
    const clearBtn = $('#btnClearWrong');
    if (clearBtn) clearBtn.disabled = !data.all_count;
    renderWrongFilters(data.categories);
    WRONG_PAGE_IDS = (data.items || []).map(q => q.id);
    const pageAllSelected = WRONG_PAGE_IDS.length > 0 && WRONG_PAGE_IDS.every(id => WRONG_SELECT.has(id));
    $('#wrongBody').innerHTML = data.count ? `<div class="wrong-select-bar">
      <div><b>批量练习</b><span>勾选错题后统一练习，最多 30 题；真实面试主观题会由 AI 评分，客观题按标准答案复核。</span></div>
      <div class="wrong-select-actions">
        <button class="btn plain mini" id="btnWrongSelectAll" type="button" onclick="toggleWrongSelectAll()">${pageAllSelected ? '取消本页' : '全选本页'}</button>
        <button class="btn primary mini" id="btnWrongPractice" type="button" onclick="startWrongSelected()" ${WRONG_SELECT.size ? '' : 'disabled'}>练习选中（${WRONG_SELECT.size}）</button>
      </div>
    </div><div class="list">` + data.items.map(q => {
      let ans = '';
      if (q.type === 's') ans = LETTERS[q.answer[0]] + '. ' + esc(q.options[q.answer[0]] || '');
      else if (q.type === 'm') ans = q.answer.map(i => LETTERS[i]).join('、') + ' ' + q.answer.map(i => esc(q.options[i] || '')).join(' / ');
      else ans = '要点：' + q.keypoints.slice(0, 2).map(esc).join('；');
      let mine = '';
      if (q.type === 'k') {
        mine = q.last_text ? esc(q.last_text) : '';
      } else if (Array.isArray(q.last_picked) && q.last_picked.length) {
        mine = q.last_picked.map(n => LETTERS[n] + '. ' + esc((q.options || [])[n] || '')).join('；');
      }
      const mineBlock = `<div class="wq-mine"><b>我的作答</b>${mine
        ? `<span>${mine}</span>`
        : `<em>暂无上次作答快照${q.wrong_count > 1 ? '（已错 ' + q.wrong_count + ' 次）' : ''}；下次答错后会自动记录。</em>`}</div>`;
      const selected = WRONG_SELECT.has(q.id);
      return `<div class="wq ${selected ? 'selected' : ''}" data-qid="${esc(q.id)}">
        <div class="top">
          <label class="wq-check"><input type="checkbox" ${selected ? 'checked' : ''} onchange="toggleWrongSelect('${q.id}')"><span>选择</span></label>
          <div class="q">${esc(q.question)}</div><span class="pill">${esc(modName(q.module))}</span><span class="pill">${levelText(q.level)}</span><span class="pill">${q.type === 's' ? '单选' : (q.type === 'm' ? '多选' : '简答')}</span></div>
        ${mineBlock}
        <div class="a"><b>参考答案</b>：${ans}${q.explain ? '<br>' + esc(q.explain) : ''}</div>
        <div class="acts">
          <button onclick="startWrongPractice(['${q.id}'])">练这题</button>
          <button onclick="removeWrong('${q.id}')">已掌握，移出</button>
        </div>
      </div>`;
    }).join('') + '</div>' : `<div class="empty">${data.all_count ? '当前分类下没有错题，换个模块或题型看看。' : '目前没有错题。去模拟面试或专项练习里攒几道吧。'}</div>`;
    const pager = $('#wrongPager');
    if (pager) pager.innerHTML = pagerHtml('wrong', data.count || 0);
  } catch (e) {
    $('#wrongBody').innerHTML = '<div class="empty">加载失败：' + esc(e.message) + '</div>';
    const pager = $('#wrongPager');
    if (pager) pager.innerHTML = '';
  }
}
PAGER_RENDER.wrong = () => openWrongDetail();
function updateWrongSelectUI() {
  const btn = $('#btnWrongPractice');
  if (btn) {
    btn.disabled = !WRONG_SELECT.size;
    btn.textContent = `练习选中（${WRONG_SELECT.size}）`;
  }
  const all = $('#btnWrongSelectAll');
  if (all) {
    const pageAll = WRONG_PAGE_IDS.length > 0 && WRONG_PAGE_IDS.every(id => WRONG_SELECT.has(id));
    all.textContent = pageAll ? '取消本页' : '全选本页';
  }
}
function toggleWrongSelect(qid) {
  if (WRONG_SELECT.has(qid)) WRONG_SELECT.delete(qid);
  else WRONG_SELECT.add(qid);
  const card = document.querySelector(`.wq[data-qid="${qid}"]`);
  if (card) {
    card.classList.toggle('selected', WRONG_SELECT.has(qid));
    const box = card.querySelector('input[type="checkbox"]');
    if (box) box.checked = WRONG_SELECT.has(qid);
  }
  updateWrongSelectUI();
}
function toggleWrongSelectAll() {
  const allSelected = WRONG_PAGE_IDS.length > 0 && WRONG_PAGE_IDS.every(id => WRONG_SELECT.has(id));
  WRONG_PAGE_IDS.forEach(id => {
    if (allSelected) WRONG_SELECT.delete(id);
    else WRONG_SELECT.add(id);
    const card = document.querySelector(`.wq[data-qid="${id}"]`);
    if (card) {
      card.classList.toggle('selected', WRONG_SELECT.has(id));
      const box = card.querySelector('input[type="checkbox"]');
      if (box) box.checked = WRONG_SELECT.has(id);
    }
  });
  updateWrongSelectUI();
}
async function startWrongPractice(ids) {
  const unique = Array.from(new Set((ids || []).filter(Boolean)));
  if (!unique.length) { toast('请先选择错题'); return; }
  if (unique.length > 30) { toast('一次最多练习 30 题，请减少勾选'); return; }
  if (!AI_CFG.configured) {
    toast('错题练习需要 AI 评分，请先在账号设置中配置 AI 接口');
    goPage('settings');
    return;
  }
  toast(`已开始 ${unique.length} 道错题强化，主观题由 AI 评分`);
  await startSession(unique, 'real', { level: 'mix', bank: 'real', wrongPractice: true });
}
function startWrongSelected() {
  startWrongPractice(Array.from(WRONG_SELECT));
}
async function openWrongKp() {
  if (!AUTH.authenticated) return showAuth('登录后查看易错知识点');
  if (VIEW !== 'wrong-kp') { goPage('wrong-kp'); return; }
  $('#wrongAnalysis').innerHTML = '<div class="loading">分析错题中…</div>';
  try {
    const analysis = await api('/wrong/analysis');
    WRONG_ANALYSIS = analysis;
    WRONG_N = analysis.count || 0;
    renderWrongAnalysis(analysis);
  } catch (e) {
    $('#wrongAnalysis').innerHTML = '<div class="empty">加载失败：' + esc(e.message) + '</div>';
  }
}
async function clearWrong() {
  if (!WRONG_N) { toast('错题本已经是空的'); return; }
  if (!(await askConfirm('清空错题本？', `将移除 ${WRONG_N} 道错题，此操作不可撤销，但不会影响答题历史。`, { confirmText: '清空错题' }))) return;
  const btn = $('#btnClearWrong');
  if (btn) btn.disabled = true;
  try {
    const r = await api('/wrong', { method: 'DELETE' });
    STATS = await api('/stats');
    WRONG_SELECT.clear();
    toast('已清空 ' + r.cleared + ' 道错题');
    await openWrongDetail();
  } catch (e) {
    toast('清空失败：' + e.message);
    if (btn) btn.disabled = false;
  }
}
async function removeWrong(qid) {
  try {
    await api('/wrong/' + qid, { method: 'DELETE' });
    WRONG_SELECT.delete(qid);
    toast('已移出错题本');
    openWrongDetail();
  } catch (e) { toast(e.message); }
}

/* ---------- 速查卡 ---------- */
function renderCheat() {
  if (!META || VIEW !== 'cheat') return;
  const groups = groupedModules();
  const box = $('#cheatBody');
  if (!box) return;
  box.innerHTML = `<div class="sec-title" style="margin-top:0"><h3>速查卡分类 · ${groups.length} 个方向</h3><p>先选分类，再进入具体方向查看核心考点、全量题目与参考答案</p></div>
    <div class="cat-grid">${groups.map(g => catCard(g, 'cheat')).join('')}</div>`;
}
async function openCheat(id, fromHash) {
  if (!AUTH.authenticated) return showAuth('登录后查看速查卡详情与参考答案');
  const moduleId = id || qsParam('module');
  if (!moduleId) { goPage('cheat'); return; }
  if (VIEW !== 'cheat-detail') { goPage('cheat-detail', { module: moduleId }); return; }
  $('#cheatDetailBody').innerHTML = '<div class="loading">加载速查详情…</div>';
  try {
    const d = await api('/cheat/' + encodeURIComponent(moduleId));
    renderCheatDetail(d);
  } catch (e) {
    $('#cheatDetailBody').innerHTML = `<div class="panel"><div class="empty">加载失败：${esc(e.message)}</div></div>`;
  }
}
function backToCheat() {
  goPage('cheat');
}
function renderCheatDetail(d) {
  const m = d.module;
  const stats = d.stats || {};
  const qs = d.questions || [];
  const typeName = { s: '单选', m: '多选', k: '简答' };
  CHEAT_TYPE = 'all';
  const qHtml = qs.map(q => {
    let answer = '';
    if (q.type === 's') answer = `${LETTERS[q.answer[0]]}. ${esc(q.options[q.answer[0]] || '')}`;
    else if (q.type === 'm') answer = q.answer.map(i => `${LETTERS[i]}. ${esc(q.options[i] || '')}`).join('；');
    else answer = (q.reference_answer || '').trim()
      ? esc(q.reference_answer)
      : (q.keypoints || []).map(esc).join('；');
    const opts = q.type === 'k' ? '' : `<div class="hq-opts">${q.options.map((o, i) =>
      `<div class="hq-opt ${q.answer.includes(i) ? 'right' : ''}"><b>${LETTERS[i]}</b><span>${esc(o)}</span></div>`).join('')}</div>`;
    return `<details class="panel hq-card" data-type="${q.type}">
      <summary><span class="hq-type t-${q.type}">${typeName[q.type] || q.type}</span><span class="hq-q">${esc(q.question)}</span><i class="chev"></i></summary>
      <div class="hq-body">${opts}
        <div class="hq-answer"><b>参考答案</b><span>${answer}</span></div>
        ${q.explain ? `<div class="hq-explain">${esc(q.explain)}</div>` : ''}
      </div>
    </details>`;
  }).join('');
  const mistakes = (d.mistakes || []).map(q => `
    <div class="cd-miss"><b>${esc(q.question)}</b><span>${esc((q.explain || (q.keypoints || [])[0] || '').slice(0, 120))}</span>
      <button class="btn plain mini" onclick="startSession(['${q.id}'])">重练这题</button></div>`).join('');
  const related = d.related || {};
  const prev = related.prev ? `<button class="btn plain mini" onclick="openCheat('${related.prev.id}')">← ${esc(related.prev.name)}</button>` : '';
  const next = related.next ? `<button class="btn plain mini" onclick="openCheat('${related.next.id}')">${esc(related.next.name)} →</button>` : '';
  const counts = { s: 0, m: 0, k: 0 };
  qs.forEach(q => { counts[q.type] = (counts[q.type] || 0) + 1; });
  $('#cheatDetailBody').innerHTML = `
    <div class="cd-top">
      <button class="btn plain mini" onclick="backToCheat()">← 返回速查分类</button>
      <span class="crumb">面试速查 / ${esc(m.name)}</span>
    </div>
    <div class="panel cd-hero">
      <div class="cd-hero-main">
        <div class="eyebrow"><i></i> ${esc(m.en || 'MODULE')} · STUDY SHEET</div>
        <h2>${esc(m.name)}</h2>
        <p>${esc(m.description)}</p>
        <div class="cd-stats">
          <span><b>${qs.length}</b> 道全量题目</span><span><b>${counts.s}</b> 单选</span>
          <span><b>${counts.m}</b> 多选</span><span><b>${counts.k}</b> 简答</span>
          <span><b>${stats.answered || 0}</b> 已练</span><span><b>${stats.accuracy || 0}%</b> 正确率</span>
        </div>
      </div>
      <div class="cd-hero-actions">
        <button class="btn primary" onclick="openSetup('practice','${m.id}')">专项练 10 题</button>
        <button class="btn ghost" onclick="openCheat('${related.next ? related.next.id : (related.prev ? related.prev.id : m.id)}')">换一个方向</button>
      </div>
    </div>
    <div class="cd-grid">
      <div class="panel cd-notes">
        <h3>核心考点</h3>
        <ul>${(m.notes || []).map(n => `<li>${esc(n)}</li>`).join('')}</ul>
      </div>
      <div class="panel cd-frame">
        <h3>面试口述框架</h3>
        <ol>
          <li><b>定义与边界</b><span>先用一句话说清它是什么、解决什么问题。</span></li>
          <li><b>原理与链路</b><span>讲关键机制、数据流与依赖关系。</span></li>
          <li><b>生产实践</b><span>给出配置、命令、指标或排障路径。</span></li>
          <li><b>风险与验证</b><span>补充失败模式、回滚方式与验证结果。</span></li>
        </ol>
      </div>
    </div>
    <div class="sec-title"><h3>全部题目与讲解</h3><p>本方向共 ${qs.length} 题，分页展示；点击题目展开参考答案与解析</p></div>
    <div class="toolbar hq-tools">
      <div class="hq-filter">
        <button class="chip on" data-type="all" onclick="cheatFilter('all')">全部 ${qs.length}</button>
        <button class="chip" data-type="s" onclick="cheatFilter('s')">单选 ${counts.s}</button>
        <button class="chip" data-type="m" onclick="cheatFilter('m')">多选 ${counts.m}</button>
        <button class="chip" data-type="k" onclick="cheatFilter('k')">简答 ${counts.k}</button>
      </div>
      <input type="search" id="cheatSearch" placeholder="在本方向 ${qs.length} 题中搜索" oninput="applyCheatFilter()">
      <span class="spacer"></span>
      <span class="hq-visible" id="hqVisible">显示 ${qs.length} / ${qs.length} 题</span>
      <button class="btn plain mini" type="button" onclick="cheatExpand(true)">全部展开</button>
      <button class="btn plain mini" type="button" onclick="cheatExpand(false)">全部收起</button>
    </div>
    <div class="hq-list" id="hqList">${qHtml}</div>
    <div id="cheatPager"></div>
    ${mistakes ? `<div class="sec-title"><h3>你的易错题</h3><p>来自本方向的错题本</p></div><div class="panel cd-miss-list">${mistakes}</div>` : ''}
    <div class="cd-foot"><div>${prev}${next}</div><button class="btn ghost mini" onclick="backToCheat()">返回全部速查卡</button></div>`;
  if (PAGER_STATE.cheat) PAGER_STATE.cheat.page = 1;
  applyCheatFilter(true);
}
function cheatFilter(type) {
  CHEAT_TYPE = type;
  $$('.hq-filter .chip').forEach(b => b.classList.toggle('on', b.dataset.type === type));
  applyCheatFilter();
}
function applyCheatFilter(keepPage) {
  const term = (($('#cheatSearch') || {}).value || '').trim().toLowerCase();
  const all = $$('#hqList .hq-card');
  const matched = all.filter(el => {
    const typeOk = CHEAT_TYPE === 'all' || el.dataset.type === CHEAT_TYPE;
    const textOk = !term || el.textContent.toLowerCase().includes(term);
    return typeOk && textOk;
  });
  const total = matched.length;
  if (!keepPage && PAGER_STATE.cheat) PAGER_STATE.cheat.page = 1;
  const { page } = pagerPage('cheat', total);
  const size = pageSize('cheat');
  const start = (page - 1) * size;
  all.forEach(el => { el.hidden = true; });
  matched.slice(start, start + size).forEach(el => { el.hidden = false; });
  const box = $('#hqVisible');
  if (box) box.textContent = total
    ? `匹配 ${total} 题 · 第 ${page}/${Math.max(1, Math.ceil(total / size))} 页`
    : `匹配 0 / ${all.length} 题`;
  const pager = $('#cheatPager');
  if (pager) pager.innerHTML = total ? pagerHtml('cheat', total) : '';
}
PAGER_RENDER.cheat = () => applyCheatFilter(true);
function cheatExpand(open) {
  $$('#hqList .hq-card').forEach(el => {
    if (!el.hidden) el.open = open;
  });
}


/* ---------- 学习看板 ---------- */
async function openDashboard() {
  if (!AUTH.authenticated) return showAuth('登录后查看学习看板与训练建议');
  if (VIEW !== 'dashboard') { goPage('dashboard'); return; }
  $('#dashBody').innerHTML = '<div class="loading">生成学习看板…</div>';
  try {
    const [stats, analysis] = await Promise.all([api('/stats'), api('/wrong/analysis')]);
    STATS = stats;
    const groups = groupedModules().map(g => ({ g: g, st: categoryStats(g) }));
    const acc = stats.answered ? Math.round(stats.correct / stats.answered * 100) : 0;
    const weak = groups.filter(x => x.st.answered > 0).sort((a, b) => a.st.accuracy - b.st.accuracy).slice(0, 2);
    const untouched = groups.filter(x => x.st.answered === 0).slice(0, 2);
    const recs = weak.concat(untouched).slice(0, 3);
    const points = (analysis.knowledge_points || []).slice(0, 4);
    const domainRows = groups.map(x => {
      const st = x.st;
      const color = st.accuracy >= 80 ? 'var(--ok)' : (st.accuracy >= 60 ? 'var(--warn)' : 'var(--bad)');
      return `<div class="dash-row">
        <span class="dash-name">${esc(x.g.name)}</span>
        <span class="dash-bar"><i class="${st.accuracy < 60 ? 'low' : ''}" style="width:${st.accuracy}%"></i></span>
        <span class="dash-pct" style="color:${st.answered ? color : 'var(--muted)'}">${st.answered ? st.accuracy + '%' : '未练'}</span>
        <span class="dash-note">${st.touched}/${x.g.mods.length} 模块</span>
      </div>`;
    }).join('');
    const recCards = recs.map(x => `<div class="dash-rec">
      <div><b>${esc(x.g.name)}</b><span>${x.st.answered ? `正确率 ${x.st.accuracy}% · 已覆盖 ${x.st.touched}/${x.g.mods.length} 个模块` : '尚未开始，建议先做 10 题摸底'}</span></div>
      <div class="dash-rec-actions">
        <button class="btn plain mini" onclick="practiceCategory('${x.g.id}')">专项练</button>
        <button class="btn plain mini" onclick="openCheat('${(x.g.mods[0] || {}).id || ''}')">看速查</button>
      </div>
    </div>`).join('');
    const pointHtml = points.length ? points.map(p => `<div class="dash-point">
      <span class="kp-tag">${esc(p.module_name)}</span><b>${esc(p.point)}</b><span>${p.count} 次错误 · ${esc((p.types || []).join(' / '))}</span>
      <button class="btn plain mini" onclick="startSession(['${(p.ids || [])[0]}'])">重练</button>
    </div>`).join('') : '<div class="empty">暂无错题知识点，先完成一轮练习。</div>';
    $('#dashBody').innerHTML = `
      <div class="dash-top">
        <div class="panel dash-score"><div class="k">综合掌握度</div><div class="v">${acc}<small>%</small></div>
          <p>${stats.answered ? `累计 ${stats.answered} 题，答对 ${stats.correct} 题` : '还没有作答记录'}</p></div>
        <div class="panel dash-score"><div class="k">待复习错题</div><div class="v">${stats.wrong_count || 0}<small>题</small></div><p>按知识点聚类后优先复习高频项</p></div>
        <div class="panel dash-score"><div class="k">模块覆盖</div><div class="v">${groups.reduce((a, x) => a + x.st.touched, 0)}<small>/${META.modules.length}</small></div><p>已产生作答记录的模块</p></div>
      </div>
      <div class="cd-grid">
        <div class="panel dash-domain"><h3>领域掌握度</h3>${domainRows}
          <div class="dash-tip">低于 60% 的领域会排进训练建议；未练领域建议先摸底。</div></div>
        <div class="panel dash-plan"><h3>下一步训练建议</h3>${recCards || '<div class="empty">题库已覆盖全部领域。</div>'}
          <button class="btn ghost mini" onclick="practiceWeak()">一键强化薄弱领域</button></div>
      </div>
      <div class="panel dash-error"><div class="sec-title"><h3>易错知识点</h3><p>按出现次数排序</p></div>${pointHtml}</div>`;
  } catch (e) {
    $('#dashBody').innerHTML = `<div class="panel"><div class="empty">加载失败：${esc(e.message)}</div></div>`;
  }
}

/* ---------- 面试记录 ---------- */
async function openRecords() {
  if (!AUTH.authenticated) return showAuth('登录后查看面试记录与完整报告');
  if (VIEW !== 'records') { goPage('records'); return; }
  $('#recordsBody').innerHTML = '<div class="loading">加载记录…</div>';
  try {
    const data = await api('/sessions');
    RECORDS_CACHE = data.items || [];
    $('#recordCount').textContent = data.count ? `共 ${data.count} 次已完成记录` : '';
    syncRecordsClear();
    renderRecordsPage();
  } catch (e) {
    $('#recordsBody').innerHTML = `<div class="panel"><div class="empty">加载失败：${esc(e.message)}</div></div>`;
    const pager = $('#recordsPager');
    if (pager) pager.innerHTML = '';
  }
}
function syncRecordsClear() {
  const btn = $('#btnClearRecords');
  if (btn) btn.disabled = !RECORDS_CACHE.length;
}
function renderRecordsPage() {
  const total = RECORDS_CACHE.length;
  syncRecordsClear();
  if (!total) {
    $('#recordsBody').innerHTML = '<div class="panel"><div class="empty">还没有已完成记录。完成一轮模拟面试或专项练习后会出现在这里。</div></div>';
    const pager = $('#recordsPager');
    if (pager) pager.innerHTML = '';
    return;
  }
  const { page } = pagerPage('records', total);
  const size = pageSize('records');
  const items = RECORDS_CACHE.slice((page - 1) * size, page * size);
  $('#recordsBody').innerHTML = `<div class="record-list">${items.map(r => {
    const pending = !!r.needs_rescore;
    const color = pending ? 'var(--warn)'
      : (r.score >= 80 ? 'var(--ok)' : (r.score >= 60 ? 'var(--warn)' : 'var(--bad)'));
    const scoreHtml = pending
      ? '<b class="record-pending">待重评</b><small>旧报告未 AI 评分</small>'
      : `${r.score}<small>分</small>`;
    return `<button class="panel record-card" onclick="openRecord('${r.id}')" title="${pending ? '旧报告尚未 AI 评分，打开报告可重新评分' : '查看完整报告'}">
      <span class="record-main"><b>${modeLabel(r.mode)}</b>
        <em>${esc((r.modules || []).join('、') || modName(r.module))}</em>
        <span class="record-meta">${r.total} 题 · 用时 ${fmtDur(r.used)} · ${esc(r.finished_at || '')}${pending ? ' · 有 ' + Number(r.pending_count || 0) + ' 题待 AI 评分' : ''}</span></span>
      <span class="record-score ${pending ? 'pending' : ''}" style="color:${color}">${scoreHtml}</span>
      <i class="chev"></i>
    </button>`;
  }).join('')}</div>`;
  const pager = $('#recordsPager');
  if (pager) pager.innerHTML = pagerHtml('records', total);
}
PAGER_RENDER.records = renderRecordsPage;
async function openRecord(id) {
  if (!id) return;
  goPage('report', { sid: id, back: 'records' });
}

/* ---------- 题库管理 ---------- */
function fillBankModuleOptions() {
  if (!META) return;
  const sel = $('#bankModule');
  const groups = groupedModules().map(g =>
    `<optgroup label="${esc(g.name)}">${g.mods.map(m => `<option value="${m.id}">${esc(m.name)}</option>`).join('')}</optgroup>`
  ).join('');
  if (sel) sel.innerHTML = '<option value="all">全部模块</option>' + groups;
  const aiSel = $('#aiModule');
  if (aiSel) aiSel.innerHTML = groups;
}
let BANK_ITEMS = [];
let AI_DRAFTS = [];
function bankSummaryLine() {
  const banks = bankInfo();
  const custom = (banks.custom || []).map(b => `${b.name} ${b.questions} 题`).join(' · ');
  const derived = (META && META.totals && META.totals.derived) || 0;
  return `默认题库 ${banks.official.questions} 题 · 真实模拟题库 ${banks.real.questions} 题 · 我的题库 ${banks.mine.questions} 题 · AI 题库 ${banks.ai.questions} 题 · 导入题库 ${banks.imported.questions} 题${derived ? ` · 另有 ${derived} 道追问衍生题（不计入抽题总量）` : ''}${custom ? ' · ' + custom : ''}`;
}
function renderBankCards() {
  const box = $('#bankCards');
  if (!box) return;
  const banks = bankInfo();
  let scope = $('#bankScope')?.value || 'all';
  if (scope.startsWith('cb_') && !(banks.custom || []).some(b => b.id === scope)) scope = 'all';
  const cards = [
    { id: 'official', ico: '公共', name: '默认题库', count: banks.official.questions, desc: '全员共享的公共题，只读；已排除真实模拟题', tag: '全员可见 · 隔离写入' },
    { id: 'real', ico: '真实', name: '真实模拟题库', count: banks.real.questions, desc: '面试官高频真题 + 本人简历/AI 生成的真实面试题', tag: '公共题 + 个人题' },
    { id: 'ai', ico: 'AI', name: 'AI 生成题库', count: banks.ai.questions, desc: 'AI 出题后写入当前账号，不会进入公共题库', tag: '仅本人可见' },
    { id: 'imported', ico: '导入', name: '我导入的题库', count: banks.imported.questions, desc: '本人导入或手动新增的题目，可编辑导出', tag: '仅本人可见' },
    { id: 'mine', ico: '我的', name: '我的全部题库', count: banks.mine.questions, desc: 'AI 生成 + 导入/新增的合集', tag: '本人私有合集' },
  ];
  const customCards = (banks.custom || []).map(c => `
    <div class="bank-card custom ${scope === c.id ? 'on' : ''}">
      <button class="bank-pick" type="button" onclick="selectBankScope('${c.id}')">
        <div class="bc-top"><span class="bc-ico">自定</span><b>${esc(c.name)}</b></div>
        <div class="bc-num">${Number(c.questions || 0)}<small>题</small></div>
        <p>本人创建的自定义题库分组；删除分组只解除归组，题目仍保留在个人题库。</p>
        <span class="bc-tag">仅本人可见 · 可自增删</span>
      </button>
      <button class="bank-del" type="button" title="删除自定义题库（题目保留）" onclick="deleteCustomBank('${c.id}')">删除</button>
    </div>`).join('');
  box.innerHTML = cards.map(c => `
    <button class="bank-card ${scope === c.id ? 'on' : ''}" type="button" onclick="selectBankScope('${c.id}')">
      <div class="bc-top"><span class="bc-ico">${c.ico}</span><b>${c.name}</b></div>
      <div class="bc-num">${Number(c.count || 0)}<small>题</small></div>
      <p>${c.desc}</p>
      <span class="bc-tag">${c.tag}</span>
    </button>`).join('') + customCards + `
    <button class="bank-card bank-add" type="button" onclick="createCustomBank()">
      <div class="bc-top"><span class="bc-ico">＋</span><b>新建自定义题库</b></div>
      <p>在默认题库之外新建一个本人题库分组，可把本人题目归入其中。</p>
      <span class="bc-tag">仅本人可见</span>
    </button>`;
}
function createCustomBank() {
  $('#modalCard').className = 'modal-card bank-create-card';
  $('#modalCard').innerHTML = `
    <div class="bank-create-shell">
      <div class="bank-create-head">
        <div class="bank-create-icon">＋</div>
        <div class="bank-create-copy">
          <span class="bank-create-kicker">自定义题库</span>
          <h3>新建题库分组</h3>
          <p>给同类题目一个独立归档位置，创建后不会复制或移动任何题目。</p>
        </div>
        <button class="bank-create-x" type="button" aria-label="关闭" onclick="closeCustomBankModal()">×</button>
      </div>
      <div class="bank-create-body">
        <label class="bank-create-label" for="customBankName">
          <span class="bank-create-label-row"><span>题库名称</span><em>必填 · 最多 20 字</em></span>
          <span class="bank-create-input">
            <input id="customBankName" type="text" maxlength="20" placeholder="例如：K8s 高频错题"
              autocomplete="off" oninput="updateBankNameCount(this.value)">
            <span id="bankNameCount" class="bank-create-count">0/20</span>
          </span>
        </label>
        <div class="bank-create-suggest">
          <b>快速填入</b>
          <button type="button" onclick="suggestBankName('K8s 高频错题')">K8s 高频错题</button>
          <button type="button" onclick="suggestBankName('数据库排障')">数据库排障</button>
          <button type="button" onclick="suggestBankName('面试冲刺')">面试冲刺</button>
        </div>
        <div class="bank-create-note">
          <span class="bank-create-note-ico">i</span>
          <p>创建后是一个空分组。可在“新增题目 / 编辑题目”的「自定义题库分组」里把本人题目归入这里；删除分组只解除归组，题目仍保留在个人题库。</p>
        </div>
      </div>
      <div class="bank-create-actions">
        <span class="bank-create-hint">仅本人可见</span>
        <button class="btn plain" type="button" onclick="closeCustomBankModal()">取消</button>
        <button class="btn primary" type="button" onclick="saveCustomBank(this)">创建题库</button>
      </div>
    </div>`;
  modalOn(true);
  setTimeout(() => {
    const el = $('#customBankName');
    if (el) {
      el.focus();
      el.onkeydown = e => { if (e.key === 'Enter') saveCustomBank(el); };
    }
  }, 40);
}
function updateBankNameCount(v) {
  const c = $('#bankNameCount');
  if (c) c.textContent = String(v || '').length + '/20';
  const el = $('#customBankName');
  if (el && el.value.trim()) el.classList.remove('invalid');
}
function suggestBankName(v) {
  const el = $('#customBankName');
  if (!el) return;
  el.value = v;
  el.classList.remove('invalid');
  updateBankNameCount(v);
  el.focus();
  el.setSelectionRange(v.length, v.length);
}
function closeCustomBankModal() {
  $('#modalCard').className = 'modal-card';
  $('#modalCard').innerHTML = '';
  modalOn(false);
}
async function saveCustomBank(btn) {
  const name = ($('#customBankName')?.value || '').trim();
  const input = $('#customBankName');
  if (!name) {
    if (input) { input.classList.add('invalid'); input.focus(); }
    toast('请输入题库名称');
    return;
  }
  if (btn) { btn.disabled = true; btn.textContent = '创建中…'; }
  try {
    const r = await api('/admin/banks', { method: 'POST', body: { name } });
    closeCustomBankModal();
    await refreshMeta();
    fillBankScope();
    const sel = $('#bankScope');
    if (sel) sel.value = r.id;
    renderBankCards();
    await openBank();
    toast('已创建题库「' + r.name + '」');
  } catch (e) {
    toast('创建失败：' + e.message);
    if (btn) { btn.disabled = false; btn.textContent = '创建题库'; }
  }
}
async function deleteCustomBank(id) {
  const b = customBankList().find(x => x.id === id);
  if (!b) return;
  if (!(await askConfirm('删除自定义题库？', `将删除分组「${b.name}」，其中 ${b.questions} 道题不会被删除，会回到“我的全部题库”。`, { confirmText: '删除分组' }))) return;
  try {
    const r = await api('/admin/banks/' + encodeURIComponent(id), { method: 'DELETE' });
    const sel = $('#bankScope');
    if (sel && sel.value === id) sel.value = 'mine';
    await refreshMeta();
    fillBankScope();
    renderBankCards();
    await openBank();
    toast(`已删除分组，${r.unassigned} 道题已保留`);
  } catch (e) {
    toast('删除失败：' + e.message);
  }
}

function fillBankScope() {
  const sel = $('#bankScope');
  if (!sel) return;
  const cur = sel.value || 'all';
  const custom = customBankList().map(b => `<option value="${b.id}">${esc(b.name)}（自定义）</option>`).join('');
  sel.innerHTML = `<option value="all">全部题库</option>
    <option value="official">默认题库</option>
    <option value="real">真实模拟题库</option>
    <option value="mine">我的全部题库</option>
    <option value="ai">AI 题库</option>
    <option value="imported">导入题库</option>${custom}`;
  sel.value = Array.from(sel.options).some(o => o.value === cur) ? cur : 'all';
}
function selectBankScope(scope) {
  const sel = $('#bankScope');
  if (sel) sel.value = scope;
  if (!PAGER_STATE.bank) PAGER_STATE.bank = { page: 1 };
  PAGER_STATE.bank.page = 1;
  renderBankCards();
  loadBank();
}
function questionSourceLabel(q) {
  if (q.source === 'followup') return '追问';
  if (q.source === 'ai') return 'AI 生成';
  if (q.owner_id === 0) return '公共';
  return '导入 / 新增';
}
function questionSourceClass(q) {
  if (q.source === 'followup') return 'followup';
  if (q.source === 'ai') return 'mine';
  return q.owner_id === 0 ? 'official' : 'imported';
}
function openBank() {
  if (!AUTH.authenticated) return showAuth('登录后使用题库管理');
  if (VIEW !== 'bank') { goPage('bank'); return; }
  BANK_OPEN = true;
  const fold = $('#bankFold');
  const workspace = $('#bankWorkspace');
  if (fold) fold.hidden = true;
  if (workspace) workspace.hidden = false;
  const summary = $('#bankSummary');
  if (summary) summary.textContent = `${META ? META.modules.length : '—'} 个模块 · ${bankSummaryLine()}`;
  fillBankScope();
  renderBankCards();
  loadAIConfig().catch(() => {});
  loadBank().catch(() => {});
}
async function toggleBank(open) {
  if (!AUTH.authenticated) return showAuth('登录后使用题库管理');
  if (open === false || (open === true && BANK_OPEN)) {
    BANK_OPEN = false;
    $('#bankFold').hidden = false;
    $('#bankWorkspace').hidden = true;
    return;
  }
  BANK_OPEN = true;
  $('#bankFold').hidden = true;
  $('#bankWorkspace').hidden = false;
  await loadBank();
}
async function loadBank(reset = false) {
  if (!AUTH.authenticated) return showAuth('登录后使用题库管理');
  if (reset && PAGER_STATE.bank) PAGER_STATE.bank.page = 1;
  BANK_OPEN = true;
  $('#bankFold').hidden = true;
  $('#bankWorkspace').hidden = false;
  show('bank');
  const module = $('#bankModule').value || 'all';
  const bank = $('#bankScope')?.value || 'all';
  const keyword = $('#bankKeyword').value.trim();
  const page = (PAGER_STATE.bank && PAGER_STATE.bank.page) || 1;
  const size = pageSize('bank');
  $('#bankList').innerHTML = '<div class="loading">加载中…</div>';
  try {
    const qs = `?bank=${encodeURIComponent(bank)}&module=${encodeURIComponent(module)}&keyword=${encodeURIComponent(keyword)}&page=${page}&page_size=${size}`;
    const data = await api('/admin/questions' + qs);
    BANK_ITEMS = data.items;
    const derived = (META && META.totals && META.totals.derived) || 0;
    $('#bankSummary').textContent = `匹配 ${data.count} 题${derived ? `（含 ${derived} 道追问衍生题）` : ''} · 第 ${data.page}/${data.total_pages} 页 · ${bankSummaryLine()}`;
    renderBankCards();
    $('#bankList').innerHTML = data.count ? `
      <table class="bank-table">
        <thead><tr><th>题目</th><th>模块</th><th class="hide-sm">来源</th><th class="hide-sm">级别</th><th class="hide-sm">题型</th><th class="ops-col">操作</th></tr></thead>
        <tbody>${data.items.map(q => {
          const threadable = (q.child_count || 0) > 0 || q.source === 'followup';
          return `
          <tr class="${q.source === 'followup' ? 'fu-row' : ''}">
            <td class="qcol">
              <div class="q-title">${q.source === 'followup' ? '<span class="fu-arrow" title="AI 追问子题">↳</span>' : ''}${threadable
                ? `<button class="q-link" type="button" onclick="openQuestionThread('${q.id}')" title="查看完整追问链路">${esc(followupText(q.question))}</button>`
                : `<span>${esc(q.question)}</span>`}</div>
              <div class="muted">${esc(q.id)}${(q.child_count || 0) > 0
                ? `<button class="fu-count" type="button" onclick="openQuestionThread('${q.id}')">追问 ${q.child_count} · 查看</button>`
                : (q.source === 'followup' ? '<span class="fu-count plain">追问子题</span>' : '')}</div>
            </td>
            <td><span class="tag-m">${esc(modName(q.module))}</span></td>
            <td class="hide-sm"><span class="tag-src ${questionSourceClass(q)}">${questionSourceLabel(q)}</span></td>
            <td class="hide-sm">${levelText(q.level)}</td>
            <td class="hide-sm"><span class="tag-m ${q.type}">${q.type === 's' ? '单选' : (q.type === 'm' ? '多选' : '简答')}</span></td>
            <td><div class="row-actions">${q.can_edit ? `
              <button class="btn plain mini" onclick="editById('${q.id}')">编辑</button>
              <button class="btn plain mini" onclick="deleteQuestion('${q.id}')">删除</button>` :
              `<span class="muted">只读</span>`}
            </div></td>
          </tr>`;
        }).join('')}
        </tbody>
      </table>` : '<div class="empty">没有匹配的题目，换个关键词或新增一题。</div>';
    const pager = $('#bankPager');
    if (pager) pager.innerHTML = pagerHtml('bank', data.count);
  } catch (e) {
    $('#bankList').innerHTML = '<div class="empty">加载失败：' + esc(e.message) + '</div>';
    const pager = $('#bankPager');
    if (pager) pager.innerHTML = '';
  }
}
PAGER_RENDER.bank = () => loadBank();
function editById(id) {
  const q = BANK_ITEMS.find(x => x.id === id);
  if (!q) return;
  if (!q.can_edit) { toast('公共题库仅管理员可编辑；个人题库仅本人可编辑'); return; }
  openEditor(q);
}
async function openQuestionThread(id) {
  if (!AUTH.authenticated) return showAuth('登录后查看追问链路');
  const card = $('#modalCard');
  card.className = 'modal-card';
  card.innerHTML = '<div class="loading">正在读取追问链路…</div>';
  modalOn(true);
  let d;
  try {
    d = await api('/questions/' + encodeURIComponent(id) + '/thread');
  } catch (err) {
    card.innerHTML = `<div class="thread-shell"><div class="thread-head">
        <span class="confirm-kicker">追问链路</span><h3>读取失败</h3></div>
      <div class="empty">${esc(err.message)}</div>
      <div class="modal-actions"><button class="btn plain" onclick="closeModal()">关闭</button></div></div>`;
    return;
  }
  const root = d.parent || {};
  const list = d.followups || [];
  const node = (q, idx) => `
    <div class="thread-node ${idx === 0 ? 'root' : 'child'}">
      <div class="thread-node-head">
        <span class="thread-step">${idx === 0 ? '原题' : '追问 ' + idx}</span>
        <span class="tag-src ${questionSourceClass(q)}">${questionSourceLabel(q)}</span>
        <span class="tag-m">${esc(modName(q.module))}</span>
        <span class="muted">${esc(q.id)}</span>
      </div>
      <div class="thread-question">${esc(idx === 0 ? q.question : followupText(q.question))}</div>
      ${idx === 0 ? '' : `<div class="thread-answer-label">候选人回答</div>
        <div class="thread-answer ${q.answer ? '' : 'empty'}">${q.answer ? esc(q.answer) : '尚未作答'}</div>
        ${q.answer_at ? `<div class="thread-time">最近保存：${esc(String(q.answer_at).replace('T', ' ').slice(0, 16))}</div>` : ''}`}
    </div>`;
  card.innerHTML = `<div class="thread-shell">
    <div class="thread-head">
      <span class="confirm-kicker">题库 · 追问链路</span>
      <h3>一题多问，逐层还原</h3>
      <p>共 ${list.length} 条追问。追问作为子题独立入库，与上方原题通过 parent_id 关联。</p>
    </div>
    <div class="thread-track">
      ${node(root, 0)}
      ${list.length ? list.map((q, i) => node(q, i + 1)).join('') : '<div class="fu-empty">这道题还没有追问记录。</div>'}
    </div>
    <div class="modal-actions">
      <button class="btn plain" type="button" onclick="closeModal()">关闭</button>
    </div>
  </div>`;
}

/* ---------- AI 题库助手 ---------- */
function setAIStatus(text, state) {
  const el = $('#aiStatus') || $('#setAiStatus');
  if (!el) return;
  el.textContent = text;
  el.className = 'ai-status' + (state ? ' ' + state : '');
}
function setAIHint(text, state) {
  const el = $('#aiHint') || $('#setAiHint');
  if (!el) return;
  el.textContent = text;
  el.className = 'ai-hint' + (state ? ' ' + state : '');
}
function aiBaseInput() { return $('#setAiBase') || $('#aiBase'); }
function aiKeyInput() { return $('#setAiKey') || $('#aiKey'); }
function aiModelInput() { return $('#setAiModel') || $('#aiModel'); }
function normalizeAIBaseField() {
  const el = aiBaseInput();
  if (!el) return;
  const v = (el.value || '').trim();
  if (v && !/^https?:\/\//i.test(v)) el.value = 'https://' + v;
}
function aiFields() {
  normalizeAIBaseField();
  return {
    base_url: (aiBaseInput()?.value || '').trim(),
    api_key: (aiKeyInput()?.value || '').trim(),
    model: (aiModelInput()?.value || '').trim(),
  };
}
async function loadAIConfig() {
  if (!AUTH.authenticated) return;
  const keyInput = aiKeyInput();
  try {
    const d = await api('/ai/config');
    AI_CFG = {
      configured: !!d.configured, base_url: d.base_url || '', model: d.model || '',
      api_key_masked: d.api_key_masked || '',
    };
    if (aiBaseInput()) aiBaseInput().value = d.base_url || '';
    if (aiModelInput()) aiModelInput().value = d.model || '';
    if (keyInput) {
      keyInput.value = '';
      keyInput.placeholder = d.configured && d.api_key_masked
        ? `已保存 ${d.api_key_masked}，留空保持不变`
        : 'sk-...（可留空用于本地模型）';
    }
    if (d.configured) {
      setAIStatus('已配置', 'on');
      setAIHint(`已保存配置 · ${d.model}`, 'ok');
    } else {
      setAIStatus('未配置', '');
      setAIHint('填写地址、Key 和模型后先测试连接', '');
    }
    const bankState = $('#aiGenState');
    if (bankState) bankState.textContent = d.configured ? `已配置 · ${d.model}` : '未配置 · 请到账号设置中配置';
    renderAIDrafts();
  } catch (e) {
    setAIStatus('读取失败', 'bad');
    setAIHint(e.message, 'bad');
  }
}
async function saveAIConfig(opts = {}) {
  const cfg = aiFields();
  if (!cfg.base_url) { toast('请填写 API 地址'); return null; }
  if (!cfg.model) { toast('请填写模型名称'); return null; }
  setAIStatus('保存中', 'busy');
  try {
    const d = await api('/ai/config', { method: 'POST', body: cfg });
    const keyInput = aiKeyInput();
    if (keyInput) {
      keyInput.value = '';
      keyInput.placeholder = d.api_key_masked ? `已保存 ${d.api_key_masked}，留空保持不变` : 'sk-...（可留空用于本地模型）';
    }
    AI_CFG = { configured: true, base_url: d.base_url || cfg.base_url, model: d.model || cfg.model,
      api_key_masked: d.api_key_masked || '' };
    setAIStatus('已配置', 'on');
    setAIHint(`已保存配置 · ${d.model}`, 'ok');
    const bankState = $('#aiGenState');
    if (bankState) bankState.textContent = `已配置 · ${d.model}`;
    if (!opts.quiet) toast('AI 配置已保存');
    return d;
  } catch (e) {
    setAIStatus('保存失败', 'bad');
    setAIHint(e.message, 'bad');
    if (!opts.quiet) toast(e.message);
    return null;
  }
}
function fillFreeAIConfig() {
  const base = aiBaseInput(), key = aiKeyInput(), model = aiModelInput();
  if (!base || !model) return;
  base.value = 'https://text.pollinations.ai/openai';
  if (key) key.value = '';
  model.value = 'openai';
  setAIStatus('待测试', '');
  setAIHint('已填入免费接口（无需 Key），点“测试连接”验证；响应速度取决于公共服务的限流', '');
  toast('已填入免费接口，请点测试连接');
}
async function testAIConnection() {
  const cfg = aiFields();
  if (!cfg.base_url || !cfg.model) { toast('请先填写 API 地址和模型'); return; }
  setAIStatus('测试中', 'busy');
  setAIHint('正在连接 AI 接口…', '');
  try {
    const d = await api('/ai/test', { method: 'POST', body: cfg });
    setAIStatus('连接正常', 'on');
    setAIHint(`连接正常 · ${d.model} · ${d.latency_ms} ms`, 'ok');
    toast(`AI 连接正常，回复：${d.reply.slice(0, 40)}`);
  } catch (e) {
    setAIStatus('连接失败', 'bad');
    setAIHint(e.message, 'bad');
    toast(e.message);
  }
}
async function clearAIConfig() {
  const ok = await askConfirm('清除 AI 配置', '将删除本账号保存的 API 地址、Key 和模型信息。已生成的草稿不会自动写入题库。', { confirmText: '清除', kicker: 'AI 配置' });
  if (!ok) return;
  try {
    await api('/ai/config', { method: 'DELETE' });
    ['#aiBase', '#aiKey', '#aiModel', '#setAiBase', '#setAiKey', '#setAiModel'].forEach(id => {
      const el = $(id); if (el) el.value = '';
    });
    AI_CFG = { configured: false, base_url: '', model: '', api_key_masked: '' };
    const keyInput = aiKeyInput();
    if (keyInput) keyInput.placeholder = 'sk-...（可留空用于本地模型）';
    AI_DRAFTS = [];
    renderAIDrafts();
    setAIStatus('未配置', '');
    setAIHint('填写地址、Key 和模型后先测试连接', '');
    const bankState = $('#aiGenState');
    if (bankState) bankState.textContent = '未配置 · 请到账号设置中配置';
    toast('AI 配置已清除');
  } catch (e) {
    setAIHint(e.message, 'bad');
    toast(e.message);
  }
}
async function generateAIQuestions() {
  const module = $('#aiModule')?.value;
  if (!module) { toast('请先选择出题模块'); return; }
  if (!AI_CFG.configured) {
    toast('请先在账号设置中配置 AI 接口');
    return;
  }
  const count = Number($('#aiCount')?.value || 3);
  if (!Number.isInteger(count) || count < 1 || count > 500) {
    toast('题目数量需为 1-500 的整数');
    return;
  }
  if (count > 50) {
    const free = (AI_CFG.base_url || '').includes('pollinations');
    const ok = await askConfirm(
      `确认生成 ${count} 道题？`,
      `AI 会分批生成，数量越多耗时越长${free ? '；免费接口生成 500 题可能需要 30 分钟以上' : ''}。生成后先预览，确认后才会写入 AI 题库。`,
      { confirmText: '开始生成', kicker: 'AI 出题' }
    );
    if (!ok) return;
  }
  const btn = $('#aiGenBtn');
  if (btn) { btn.disabled = true; btn.textContent = '生成中…'; }
  const progress = $('#aiProgress');
  if (progress) progress.textContent = `正在生成 0 / ${count} 题，请保持页面打开…`;
  setAIHint(count > 10 ? `AI 正在分批生成 ${count} 道题，请稍候；生成完成后会显示预览。` : 'AI 正在生成题目，可能需要十几秒…', '');
  try {
    const d = await api('/ai/generate', { method: 'POST', body: {
      module,
      level: Number($('#aiLevel')?.value || 1),
      count,
    }});
    AI_DRAFTS = d.drafts || [];
    renderAIDrafts(d.skipped || 0);
    if (progress) progress.textContent = `本次请求 ${count} 题，实际生成 ${AI_DRAFTS.length} 题${d.skipped ? `，跳过 ${d.skipped} 条重复/无效内容` : ''}。`;
    setAIHint(`已生成 ${AI_DRAFTS.length} 道题，预览后确认写入`, 'ok');
    toast(`AI 已生成 ${AI_DRAFTS.length} 道题`);
  } catch (e) {
    setAIStatus('生成失败', 'bad');
    setAIHint(e.message, 'bad');
    if (progress) progress.textContent = '';
    toast(e.message);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '生成题目'; }
  }
}
function renderAIDrafts(skipped = 0) {
  const box = $('#aiDrafts');
  if (!box) return;
  if (!AI_DRAFTS.length) {
    box.innerHTML = '<div class="ai-empty">还没有生成题目。配置好接口后，选择题库模块与题量，让 AI 先出一组草稿。</div>';
    return;
  }
  const showLimit = 80;
  const shown = AI_DRAFTS.slice(0, showLimit);
  const cards = shown.map((q, i) => {
    let answerHtml = '';
    if (q.type === 's' || q.type === 'm') {
      const right = new Set((q.answer || []).map(Number));
      answerHtml = `<div class="ai-opts">${(q.options || []).map((o, idx) =>
        `<span class="${right.has(idx) ? 'right' : ''}">${LETTERS[idx]}. ${esc(o)}</span>`).join('')}</div>`;
    } else {
      answerHtml = `<div class="ai-kps">${(q.keypoints || []).map(x => `· ${esc(x)}`).join('<br>')}</div>`;
    }
    return `<div class="ai-draft">
      <div class="ai-draft-top"><span class="tag-m ${q.type}">${q.type === 's' ? '单选' : (q.type === 'm' ? '多选' : '简答')}</span><span class="pill">${esc(modName(q.module))}</span><span class="pill">${levelText(q.level)}</span></div>
      <div class="ai-draft-q">${i + 1}. ${esc(q.question)}</div>
      ${answerHtml}
      <div class="ai-draft-explain">${esc(q.explain || '（AI 未提供解析）')}</div>
    </div>`;
  }).join('');
  box.innerHTML = `<div class="ai-draft-head"><span>已生成 ${AI_DRAFTS.length} 题${skipped ? `，跳过 ${skipped} 条无效/重复内容` : ''}${AI_DRAFTS.length > showLimit ? ` · 仅预览前 ${showLimit} 题` : ''}</span><button class="btn primary mini" type="button" onclick="importAIDrafts()">全部加入 AI 题库</button></div>${cards}
    ${AI_DRAFTS.length > showLimit ? `<div class="ai-empty">其余 ${AI_DRAFTS.length - showLimit} 题未在页面展开，点击“全部加入 AI 题库”会一并写入。</div>` : ''}`;
}
async function importAIDrafts() {
  if (!AI_DRAFTS.length) return;
  try {
    const d = await api('/admin/import', {
      method: 'POST',
      body: { questions: AI_DRAFTS, scope: 'mine', source: 'ai' },
    });
    toast(`已写入 AI 题库：新增 ${d.created || 0} 题${d.updated ? `，更新 ${d.updated} 题` : ''}（仅本账号可见）`);
    AI_DRAFTS = [];
    renderAIDrafts();
    setAIHint('已写入当前账号的 AI 私有题库，可以继续生成下一组', 'ok');
    await refreshMeta();
    if (BANK_OPEN) loadBank();
  } catch (e) {
    toast('写入失败：' + e.message);
  }
}

function modalOn(on) { $('#modal').classList.toggle('on', !!on); }
let CONFIRM_RESOLVE = null;

function askConfirm(title, message, opts = {}) {
  return new Promise(resolve => {
    if (CONFIRM_RESOLVE) {
      const prev = CONFIRM_RESOLVE;
      CONFIRM_RESOLVE = null;
      prev(false);
    }
    CONFIRM_RESOLVE = resolve;
    $('#modalCard').className = 'modal-card confirm-card';
    $('#modalCard').innerHTML = `
      <div class="confirm-copy">
        <span class="confirm-kicker">${esc(opts.kicker || '请确认操作')}</span>
        <h3>${esc(title)}</h3>
        <p>${esc(message)}</p>
      </div>
      <div class="modal-actions confirm-actions">
        <button class="btn plain" type="button" onclick="resolveConfirm(false)">${esc(opts.cancelText || '取消')}</button>
        <button class="btn primary" type="button" onclick="resolveConfirm(true)">${esc(opts.confirmText || '确认')}</button>
      </div>`;
    modalOn(true);
  });
}

function resolveConfirm(ok) {
  const resolve = CONFIRM_RESOLVE;
  CONFIRM_RESOLVE = null;
  modalOn(false);
  $('#modalCard').className = 'modal-card';
  $('#modalCard').innerHTML = '';
  if (resolve) resolve(!!ok);
}

function closeModal() {
  if (CONFIRM_RESOLVE) {
    const resolve = CONFIRM_RESOLVE;
    CONFIRM_RESOLVE = null;
    modalOn(false);
    $('#modalCard').className = 'modal-card';
    $('#modalCard').innerHTML = '';
    resolve(false);
    return;
  }
  modalOn(false);
  EDITING = null;
  $('#modalCard').className = 'modal-card';
}

function openEditor(q) {
  if (q) {
    EDITING = {
      id: q.id, module: q.module, level: q.level, type: q.type, question: q.question,
      options: (q.options || []).slice(), answer: (q.answer || []).slice(),
      keypoints: (q.keypoints || []).slice(), explain: q.explain || '',
      reference_answer: q.reference_answer || '', bank_id: q.bank_id || '',
      scope: q.owner_id === 0 ? 'official' : 'mine', source: q.source || 'manual',
      isNew: false,
    };
    if (EDITING.type !== 'k' && EDITING.options.length < 2) EDITING.options = ['', '', ''];
  } else {
    const current = $('#bankScope')?.value || '';
    const preferredBank = current.startsWith('cb_') ? current : '';
    const preferred = current === 'official' && AUTH.user && AUTH.user.role === 'admin'
      ? 'official' : 'mine';
    EDITING = {
      id: '', module: META.modules[0].id, level: 1, type: 's', question: '',
      options: ['', '', '', ''], answer: [0], keypoints: [''], explain: '',
      reference_answer: '', bank_id: preferredBank, isNew: true,
      scope: preferred, source: 'manual',
    };
  }
  renderEditor();
  modalOn(true);
}

function renderEditor() {
  const e = EDITING;
  const isChoice = e.type !== 'k';
  const multi = e.type === 'm';
  const customBanks = customBankList();
  const bankOptions = ['<option value="">不归入自定义题库</option>']
    .concat(customBanks.map(b => `<option value="${b.id}" ${b.id === e.bank_id ? 'selected' : ''}>${esc(b.name)}</option>`))
    .join('');
  $('#modalCard').className = 'modal-card';
  $('#modalCard').innerHTML = `
    <div class="modal-head">
      <div><h3>${e.isNew ? '新增题目' : '编辑题目 ' + esc(e.id)}</h3>
      <p>${isChoice ? '勾选正确答案（单选只能勾一个，多选至少两个）' : '参考要点每行一条，用于自评对照'}</p></div>
      <button class="x" onclick="closeModal()">关闭</button>
    </div>
    <div class="form-grid">
      <div class="form-row"><label>题目 ID</label>
        <input type="text" id="f_id" value="${esc(e.id)}" ${e.isNew ? 'placeholder="留空自动生成（字母/数字/短横线）"' : 'readonly'}
        ${e.isNew ? '' : 'style="opacity:.65"'}>
      </div>
      <div class="form-row"><label>模块</label>
        <select id="f_module">${META.modules.map(m => `<option value="${m.id}" ${m.id === e.module ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select>
      </div>
      <div class="form-row"><label>级别</label>
        <select id="f_level">
          <option value="1" ${e.level === 1 ? 'selected' : ''}>初级</option>
          <option value="2" ${e.level === 2 ? 'selected' : ''}>中级</option>
          <option value="3" ${e.level === 3 ? 'selected' : ''}>高级</option>
        </select>
      </div>
      <div class="form-row"><label>题型</label>
        <select id="f_type" onchange="onTypeChange()">
          <option value="s" ${e.type === 's' ? 'selected' : ''}>单选</option>
          <option value="m" ${e.type === 'm' ? 'selected' : ''}>多选</option>
          <option value="k" ${e.type === 'k' ? 'selected' : ''}>简答 / 场景</option>
        </select>
      </div>
    </div>
    <div class="form-row"><label>题库范围</label>
      ${AUTH.user && AUTH.user.role === 'admin' ? `
        <select id="f_scope" ${e.isNew ? '' : 'disabled'}>
          <option value="official" ${e.scope === 'official' ? 'selected' : ''}>公共题库（全员共享）</option>
          <option value="mine" ${e.scope === 'mine' ? 'selected' : ''}>我的题库（仅本人可见）</option>
        </select>` : `
        <div class="scope-lock">我的题库 · 仅当前账号可见</div>`}
      <div class="small-note">公共题库只有管理员可以编辑；AI 生成与本人新增的题目只保存在个人题库，不会出现在其他账号中。</div>
    </div>
    <div class="form-row" id="f_bank_box" style="display:${e.scope === 'mine' ? 'block' : 'none'}">
      <label>自定义题库分组</label>
      <select id="f_bank" onchange="readEditorForm()">${bankOptions}</select>
      <div class="small-note">只影响本人题目的归组；不选择时仍留在“我的全部题库”。</div>
    </div>
    <div class="form-row"><label>题干</label><textarea id="f_question" style="min-height:76px">${esc(e.question)}</textarea></div>
    <div class="form-row" id="f_options_box" style="display:${isChoice ? 'block' : 'none'}">
      <label>选项（勾选正确答案）</label>
      <div id="f_options">
        ${e.options.map((o, i) => `
          <div class="opt-row">
            <input class="pick" type="${multi ? 'checkbox' : 'radio'}" name="f_ans" value="${i}" ${e.answer.includes(i) ? 'checked' : ''}>
            <span style="color:var(--muted);width:16px">${LETTERS[i]}.</span>
            <input type="text" class="opt-text" value="${esc(o)}">
            <button class="del" onclick="removeOption(this)">删</button>
          </div>`).join('')}
      </div>
      <button class="btn plain mini" onclick="addOption()">+ 增加选项</button>
    </div>
    <div class="form-row" id="f_keypoints_box" style="display:${isChoice ? 'none' : 'block'}">
      <label>参考要点（每行一条）</label>
      <textarea id="f_keypoints" style="min-height:110px">${esc(e.keypoints.join('\n'))}</textarea>
    </div>
    <div class="form-row" id="f_ref_box" style="display:${isChoice ? 'none' : 'block'}">
      <label>参考答案（完整作答示例）</label>
      <textarea id="f_reference" style="min-height:100px" placeholder="写一段可以直接朗读的完整回答，而不是只列要点">${esc(e.reference_answer)}</textarea>
      <div class="small-note">真实模拟报告会优先展示这段内容；留空时仍显示参考要点。</div>
    </div>
    <div class="form-row"><label>解析 / 评分说明</label>
      <textarea id="f_explain">${esc(e.explain)}</textarea>
      <div class="small-note">会显示在练习反馈与报告里，建议写清判断依据。</div>
    </div>
    <div class="modal-actions">
      <button class="btn plain" onclick="closeModal()">取消</button>
      <button class="btn primary" onclick="saveQuestion()">保存</button>
    </div>`;
}

function readEditorForm() {
  const e = EDITING;
  e.id = ($('#f_id').value || '').trim();
  e.module = $('#f_module').value;
  e.level = Number($('#f_level').value);
  e.type = $('#f_type').value;
  e.question = $('#f_question').value.trim();
  const box = $('#f_options_box');
  if (box && box.style.display !== 'none') {
    const rows = $$('#f_options .opt-row');
    e.options = rows.map(r => r.querySelector('.opt-text').value.trim());
    e.answer = rows.map((r, i) => r.querySelector('.pick').checked ? i : -1).filter(i => i >= 0);
  }
  const sc = $('#f_scope');
  if (sc) e.scope = sc.value;
  const bank = $('#f_bank');
  if (bank) e.bank_id = bank.value;
  const ref = $('#f_reference');
  if (ref) e.reference_answer = ref.value.trim();
  const kp = $('#f_keypoints');
  if (kp) e.keypoints = kp.value.split('\n').map(s => s.trim()).filter(Boolean);
  const ex = $('#f_explain');
  if (ex) e.explain = ex.value.trim();
}

function onTypeChange() {
  readEditorForm();
  const oldAnswer = EDITING.answer;
  EDITING.type = $('#f_type').value;
  if (EDITING.type === 's') EDITING.answer = oldAnswer.length ? [oldAnswer[0]] : [];
  if (EDITING.type === 'k') EDITING.answer = [];
  if (EDITING.type !== 'k' && EDITING.options.length < 2) {
    EDITING.options = EDITING.options.concat(['', ''].slice(0, 2 - EDITING.options.length));
  }
  renderEditor();
}
function addOption() {
  readEditorForm();
  if (EDITING.options.length >= LETTERS.length) {
    toast('选择题最多 8 个选项（A-H）');
    return;
  }
  EDITING.options.push('');
  renderEditor();
}
function removeOption(btn) {
  readEditorForm();
  const row = btn.closest('.opt-row');
  const idx = $$('#f_options .opt-row').indexOf(row);
  if (EDITING.options.length <= 2) { toast('至少保留两个选项'); return; }
  EDITING.options.splice(idx, 1);
  EDITING.answer = EDITING.answer.filter(i => i !== idx).map(i => i > idx ? i - 1 : i);
  renderEditor();
}

async function saveQuestion() {
  readEditorForm();
  const e = EDITING;
  if (!e.id) e.id = 'q-' + Date.now().toString(36);
  if (!e.question) { toast('题干不能为空'); return; }
  if (e.type !== 'k') {
    if (e.answer.length === 0) { toast('请勾选正确答案'); return; }
    if (e.type === 's' && e.answer.length > 1) { toast('单选题只能有一个正确答案'); return; }
  } else if (!e.keypoints.length) { toast('简答题至少写一条参考要点'); return; }

  const payload = {
    id: e.id, module: e.module, level: e.level, type: e.type, question: e.question,
    options: e.options, answer: e.answer, keypoints: e.keypoints, explain: e.explain,
    reference_answer: e.reference_answer || '',
    bank_id: e.scope === 'mine' ? (e.bank_id || '') : '',
    scope: e.scope, source: e.source,
  };
  try {
    if (e.isNew) await api('/admin/questions', { method: 'POST', body: payload });
    else await api('/admin/questions/' + e.id, { method: 'PUT', body: payload });
    closeModal();
    toast('已保存');
    await refreshMeta();
    await loadBank();
  } catch (err) { toast(err.message); }
}

async function deleteQuestion(id) {
  if (!(await askConfirm('删除这道题？', `题目 ${id} 及其关联的错题记录都会被移除，此操作不可撤销。`, { confirmText: '删除题目' }))) return;
  try {
    await api('/admin/questions/' + id, { method: 'DELETE' });
    toast('已删除');
    await refreshMeta();
    await loadBank();
  } catch (e) { toast(e.message); }
}

async function exportBank() {
  try {
    const bank = $('#bankScope')?.value || 'all';
    const data = await api('/admin/export?bank=' + encodeURIComponent(bank));
    const blob = new Blob([JSON.stringify({ modules: data.modules, questions: data.questions }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `cloud-interview-${$('#bankScope')?.value || 'bank'}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
    toast('已导出 ' + data.questions.length + ' 题');
  } catch (e) { toast(e.message); }
}

async function importBank(file) {
  if (!file) return;
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const items = Array.isArray(parsed) ? parsed : (parsed.questions || []);
    if (!items.length) { toast('文件里没有 questions 数组'); return; }
    const scope = AUTH.user && AUTH.user.role === 'admin' && $('#bankScope')?.value === 'official'
      ? 'official' : 'mine';
    const scopeValue = $('#bankScope')?.value || '';
    const bankId = scope === 'mine' && scopeValue.startsWith('cb_') ? scopeValue : '';
    const r = await api('/admin/import', {
      method: 'POST',
      body: { questions: items, scope, source: 'manual', bank_id: bankId },
    });
    toast(`导入到${bankId ? '自定义题库' : (scope === 'official' ? '公共题库' : '我的题库')}：新增 ${r.created}，更新 ${r.updated}`);
    await refreshMeta();
    await loadBank();
  } catch (e) {
    toast('导入失败：' + e.message);
  } finally {
    $('#importFile').value = '';
  }
}

async function refreshMeta() {
  try {
    META = await api('/meta');
    STATS = await api('/stats');
    const hero = $('#heroCount');
    if (hero) hero.textContent = META.totals.questions;
    fillBankModuleOptions();
    renderHome();
    renderCheat();
    renderModules();
  } catch (e) { /* ignore */ }
}

/* ---------- 导航与键盘 ---------- */
/* ---------- AI 新闻 ---------- */
const NEWS_CAT_STYLE = {
  '模型发布': 'model', '产业融资': 'fund', '硬件算力': 'chip', '研究论文': 'paper',
  '具身智能': 'robot', '安全治理': 'safety', '政策与落地': 'policy',
  '行业观察': 'industry', '应用落地': 'app',
};
function pad2(n) { return String(n).padStart(2, '0'); }
function localDateStr(d = new Date()) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
function newsDateLabel(s, long) {
  if (!s) return '暂无新闻';
  const a = s.split('-');
  if (a.length !== 3) return s;
  return long ? `${a[0]}年${Number(a[1])}月${Number(a[2])}日` : `${Number(a[1])}月${Number(a[2])}日`;
}
function newsMonthLabel(s) {
  if (!s) return '—';
  const a = s.split('-');
  return a.length === 2 ? `${a[0]} 年 ${Number(a[1])} 月` : s;
}
function newsWeekday(s) {
  const a = s.split('-').map(Number);
  if (a.length !== 3) return '';
  return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][new Date(a[0], a[1] - 1, a[2]).getDay()];
}
function newsTimeLabel(v) {
  const t = String(v || '').split(' ')[1] || '';
  return t || '当日';
}
function newsCatClass(cat) { return NEWS_CAT_STYLE[cat] || 'app'; }
function newsEmpty(text) { return `<div class="news-empty">${esc(text)}</div>`; }

function newsCard(item) {
  const cls = 'news-card cat-' + newsCatClass(item.category);
  const inner = `
    <div class="news-card-top">
      <span class="news-cat">${esc(item.category || 'AI 动态')}</span>
      <span class="news-time">${esc(newsTimeLabel(item.published_at))}</span>
    </div>
    <h4>${esc(item.title)}</h4>
    <p>${esc(item.summary || '点击查看原文与更多细节。')}</p>
    <div class="news-card-foot"><span>${esc(item.source || '网络公开来源')}</span><em>阅读原文 ↗</em></div>`;
  if (item.url) {
    return `<a class="${cls}" href="${esc(item.url)}" target="_blank" rel="noopener noreferrer">${inner}</a>`;
  }
  return `<article class="${cls}">${inner}</article>`;
}

function renderNewsLatest(data) {
  const stale = !!data.stale;
  NEWS_STATE.latestItems = data.items || [];
  $('#newsHeroDate').textContent = newsDateLabel(data.latest_date, true);
  $('#newsHeroCount').textContent = stale
    ? `今日暂无更新，展示最近一日 · ${data.count} 条`
    : `最新一日 · ${data.count} 条 AI 新闻`;
  $('#newsLatestMeta').textContent = stale
    ? `今日（${newsDateLabel(data.today)}）暂未抓取到新内容，先展示 ${newsDateLabel(data.latest_date, true)}`
    : `${newsDateLabel(data.latest_date, true)} · 只展示最新日期，历史内容已归档`;
  renderNewsLatestPage();
}
function renderNewsLatestPage() {
  const total = NEWS_STATE.latestItems.length;
  if (!total) {
    $('#newsLatest').innerHTML = newsEmpty('今天还没有抓取到 AI 新闻。点击右上角“刷新今日新闻”再试一次。');
    const pager = $('#newsLatestPager');
    if (pager) pager.innerHTML = '';
    return;
  }
  const { page } = pagerPage('news', total);
  const size = pageSize('news');
  $('#newsLatest').innerHTML = NEWS_STATE.latestItems.slice((page - 1) * size, page * size).map(newsCard).join('');
  const pager = $('#newsLatestPager');
  if (pager) pager.innerHTML = pagerHtml('news', total);
}
PAGER_RENDER.news = renderNewsLatestPage;

async function loadNewsMonth(month) {
  const m = month || NEWS_STATE.month || localDateStr().slice(0, 7);
  const data = await api('/news?month=' + encodeURIComponent(m));
  NEWS_STATE.month = m;
  renderNewsCalendar(data);
}

async function loadNewsRecent() {
  const data = await api('/news?recent=5');
  renderNewsArchiveIndex(data);
}

function renderNewsArchiveIndex(data) {
  const { start_date: start, end_date: end } = data;
  if (start && end) {
    const sameYear = start.slice(0, 4) === end.slice(0, 4);
    $('#newsArchiveRange').textContent = sameYear
      ? `${newsDateLabel(start, false)}–${newsDateLabel(end, false)}`
      : `${newsDateLabel(start, true)}–${newsDateLabel(end, true)}`;
  } else {
    $('#newsArchiveRange').textContent = '—';
  }
  const days = data.days || [];
  $('#newsArchiveIndex').innerHTML = days.length ? days.map(d => `
    <button class="news-archive-row ${d.date === NEWS_STATE.activeDate ? 'on' : ''}" type="button"
      ${d.count ? '' : 'disabled'} onclick="openNewsDate('${d.date}')">
      <span>
        <b>${newsDateLabel(d.date, true)}</b>
        <small>${newsWeekday(d.date)} · ${d.count} 条新闻</small>
        ${d.preview ? `<i class="news-archive-preview">${esc(d.preview)}</i>` : ''}
      </span>
      <em>${d.count ? '进入页面 →' : '暂无新闻'}</em>
    </button>`).join('') : newsEmpty('当前日期前 5 天暂无新闻归档。');
}

function renderNewsCalendar(data) {
  const month = data.month;
  const year = Number(month.slice(0, 4));
  const mon = Number(month.slice(5, 7));
  const countByDate = {};
  (data.days || []).forEach(d => { countByDate[d.date] = d.count; });
  const firstOffset = (new Date(year, mon - 1, 1).getDay() + 6) % 7;
  const totalDays = new Date(year, mon, 0).getDate();
  const today = localDateStr();
  let cells = Array.from({ length: firstOffset }, () => '<div class="cal-blank"></div>');
  for (let d = 1; d <= totalDays; d++) {
    const ds = `${month}-${pad2(d)}`;
    const n = countByDate[ds] || 0;
    const classes = ['cal-day', n ? 'has-news' : '', ds === today ? 'is-today' : '', ds === NEWS_STATE.activeDate ? 'active' : ''].filter(Boolean).join(' ');
    cells.push(`<button class="${classes}" type="button" data-date="${ds}" ${n ? '' : 'disabled'} onclick="openNewsDate('${ds}')" aria-label="${newsDateLabel(ds, true)}，${n} 条新闻">
      <span>${d}</span>${n ? `<em>${n}</em>` : ''}
    </button>`);
  }
  const tail = (7 - ((firstOffset + totalDays) % 7)) % 7;
  cells.push(...Array.from({ length: tail }, () => '<div class="cal-blank"></div>'));
  $('#newsMonthLabel').textContent = newsMonthLabel(month);
  $('#newsMonthCount').textContent = data.total ? `${data.days.length} 天有新闻 · 共 ${data.total} 条` : '本月暂无归档';
  $('#newsCalendar').innerHTML = cells.join('');
}

async function openNewsDate(date, fromHash = false) {
  if (!date) return;
  if (VIEW !== 'news-detail') { goPage('news-detail', { date: date }); return; }
  NEWS_STATE.activeDate = date;
  $('#newsDetailTitle').textContent = `${newsDateLabel(date, true)} · ${newsWeekday(date)}`;
  $('#newsDetailMeta').textContent = '正在读取当天新闻归档…';
  $('#newsDetailCount').textContent = '加载中…';
  $('#newsDetailCards').innerHTML = newsEmpty('正在读取当天新闻…');
  try {
    const data = await api('/news?date=' + encodeURIComponent(date));
    NEWS_STATE.detailItems = data.items || [];
    $('#newsDetailMeta').textContent = `按发布时间倒序 · 共 ${data.count} 条新闻`;
    $('#newsDetailCount').textContent = `${data.count} 条 · ${newsDateLabel(date, true)}`;
    renderNewsDetailPage();
  } catch (e) {
    NEWS_STATE.detailItems = [];
    const pager = $('#newsDetailPager');
    if (pager) pager.innerHTML = '';
    $('#newsDetailMeta').textContent = '读取失败：' + e.message;
    $('#newsDetailCount').textContent = '读取失败';
    $('#newsDetailCards').innerHTML = newsEmpty(e.message);
  }
}
function renderNewsDetailPage() {
  const total = NEWS_STATE.detailItems.length;
  if (!total) {
    $('#newsDetailCards').innerHTML = newsEmpty('这一天没有新闻归档。');
    const pager = $('#newsDetailPager');
    if (pager) pager.innerHTML = '';
    return;
  }
  const { page } = pagerPage('newsDetail', total);
  const size = pageSize('newsDetail');
  $('#newsDetailCards').innerHTML = NEWS_STATE.detailItems.slice((page - 1) * size, page * size).map(newsCard).join('');
  const pager = $('#newsDetailPager');
  if (pager) pager.innerHTML = pagerHtml('newsDetail', total);
}
PAGER_RENDER.newsDetail = renderNewsDetailPage;

async function loadNews() {
  if (NEWS_STATE.loading) return;
  NEWS_STATE.loading = true;
  $('#newsLatest').innerHTML = newsEmpty('正在读取今日 AI 新闻…');
  try {
    const data = await api('/news');
    NEWS_STATE.latestDate = data.latest_date;
    const month = data.latest_date ? data.latest_date.slice(0, 7) : localDateStr().slice(0, 7);
    renderNewsLatest(data);
    await Promise.all([
      loadNewsMonth(month),
      loadNewsRecent().catch(e => {
        $('#newsArchiveIndex').innerHTML = newsEmpty('近五天归档读取失败：' + e.message);
        $('#newsArchiveRange').textContent = '读取失败';
      }),
    ]);
  } catch (e) {
    $('#newsHeroDate').textContent = '读取失败';
    $('#newsHeroCount').textContent = '请确认服务端正在运行';
    $('#newsLatestMeta').textContent = e.message;
    $('#newsLatest').innerHTML = newsEmpty('新闻接口暂时不可用：' + e.message);
  } finally {
    NEWS_STATE.loading = false;
  }
}

function openNews() {
  if (VIEW !== 'news') { goPage('news'); return; }
  loadNews();
}

function shiftNewsMonth(delta) {
  if (!NEWS_STATE.month) return;
  const y = Number(NEWS_STATE.month.slice(0, 4));
  const m = Number(NEWS_STATE.month.slice(5, 7));
  const d = new Date(y, m - 1 + delta, 1);
  loadNewsMonth(`${d.getFullYear()}-${pad2(d.getMonth() + 1)}`).catch(e => toast(e.message));
}

async function refreshNews() {
  const btn = $('#newsRefreshBtn');
  const oldText = btn.textContent;
  btn.disabled = true;
  btn.textContent = '抓取中…';
  try {
    const r = await api('/news/refresh', { method: 'POST' });
    if (r.added) toast(`已抓取 ${r.added} 条新内容，今日共 ${r.items} 条`);
    else if (r.errors && r.errors.length) toast('暂时没有新内容，部分来源不可用');
    else toast('今天暂时没有新的 AI 新闻');
    await loadNews();
  } catch (e) {
    toast('刷新失败：' + e.message);
  } finally {
    btn.disabled = false;
    btn.textContent = oldText;
  }
}


function applyHash() {
  const h = (location.hash || '').replace(/^#/, '');
  if (h.startsWith('cheat/')) return goPage('cheat-detail', { module: decodeURIComponent(h.slice(6)) });
  if (h.startsWith('news/')) return goPage('news-detail', { date: decodeURIComponent(h.slice(5)) });
  if (['home', 'news', 'bank', 'wrong', 'cheat', 'setup', 'dashboard', 'records', 'users', 'help', 'settings'].includes(h)) openTab(h);
}
window.addEventListener('hashchange', applyHash);

function openTab(v) {
  if (AUTH_VIEWS.includes(v) && !AUTH.authenticated) {
    return showAuth('该页面需要登录后解锁');
  }
  if (ADMIN_VIEWS.includes(v)) {
    if (!AUTH.authenticated) return showAuth('该页面需要管理员登录');
    if ((AUTH.user && AUTH.user.role) !== 'admin') { toast('用户管理仅管理员可用'); return; }
  }
  if (v === 'setup') return openSetup('interview');
  goPage(v);
}

document.addEventListener('keydown', e => {
  const modal = $('#modal');
  if (modal && modal.classList.contains('on')) {
    if (e.key === 'Escape') { e.preventDefault(); closeModal(); }
    return;
  }
  const sessionView = $('#view-session');
  if (!SESS || !sessionView || !sessionView.classList.contains('on')) {
    if (e.key === 'Escape') closeModal();
    return;
  }
  const q = SESS.qs[SESS.idx];
  if (!q) return;
  const tag = (document.activeElement && document.activeElement.tagName) || '';
  if (q.type !== 'k' && /^[1-9]$/.test(e.key)) {
    const n = Number(e.key) - 1;
    if (n < q.options.length) { e.preventDefault(); pick(n); }
  }
  if (e.key === 'Enter' && !e.shiftKey && tag !== 'TEXTAREA') {
    e.preventDefault();
    saveAndNext();
  }
});

bind('btnStartInterview', 'click', () => openSetup('interview'));
bind('btnStartPractice', 'click', () => openSetup('practice', 'all'));
bind('btnRealInterview', 'click', () => openSetup('real'));
bind('bankScope', 'change', () => loadBank(true));
bind('bankModule', 'change', loadBank);
bind('bankKeyword', 'keydown', e => { if (e.key === 'Enter') loadBank(); });
bind('importFile', 'change', e => importBank(e.target.files[0]));
bind('modal', 'click', e => { if (e.target.id === 'modal') closeModal(); });
bind('themeBtn', 'click', toggleTheme);
bind('authBtn', 'click', () => {
  if (AUTH.authenticated) toggleAuthMenu();
  else showAuth('');
});
bind('authLoginTab', 'click', () => renderAuth('login'));
bind('authRegTab', 'click', () => renderAuth('register'));
bind('authForm', 'submit', submitAuth);
bind('authGuest', 'click', startGuest);
bind('btnClearRecords', 'click', clearHistory);
bind('btnClearWrong', 'click', clearWrong);
// 新闻页保持打开时每 30 分钟拉取一次；服务端仍按 1800 秒缓存兜底。
setInterval(() => {
  if (VIEW === 'news' && !document.hidden) openNews();
}, 30 * 60 * 1000);
bind('newsPrevMonth', 'click', () => shiftNewsMonth(-1));
bind('newsNextMonth', 'click', () => shiftNewsMonth(1));
bind('newsRefreshBtn', 'click', refreshNews);
bind('newsTodayBtn', 'click', () => {
  const view = $('#view-news');
  if (view) view.scrollIntoView({ behavior: 'smooth', block: 'start' });
});
bind('newsDetailBack', 'click', () => goPage('news'));
applyTheme(currentTheme(), false);

boot();



