/* 前后端分离 API 地址配置
 * 本地开发端（5173/5174/4173）默认请求同主机的 8787 后端；
 * 其他静态部署默认同源，由 Nginx 或网关反向代理 /api。
 * 可用 ?api=http://后端地址:8787 临时覆盖，也可设置 window.CI_API_BASE。
 */
(function () {
  var DEV_PORTS = { '5173': 1, '5174': 1, '4173': 1 };
  var api = new URLSearchParams(location.search).get('api');
  if (!api) {
    api = (window.CI_API_BASE !== undefined)
      ? window.CI_API_BASE
      : (DEV_PORTS[location.port]
        ? 'http://' + (location.hostname || '127.0.0.1') + ':8787'
        : '');
  }
  window.CI_CONFIG = { apiBase: String(api || '').replace(/\/+$/, '').replace(/\/api$/, '') };
})();
