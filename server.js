'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const api = require('./lib/api');
const store = require('./lib/store');

const PORT = Number(process.env.PORT || 5173);
const HOST = process.env.HOST || '0.0.0.0';
const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

const routes = [];
function add(method, pattern, handler, opts) {
  const keys = [];
  const regex = new RegExp(
    '^' +
      pattern.replace(/\/:([A-Za-z0-9_]+)/g, (_, k) => {
        keys.push(k);
        return '/([^/]+)';
      }) +
      '$'
  );
  routes.push({ method, regex, keys, handler, opts: opts || {} });
}

/* -------- 接口路由 -------- */
add('POST', '/api/auth/login', api.login);
add('POST', '/api/auth/logout', api.logout);
add('GET', '/api/me', api.me);
add('POST', '/api/me/profile', api.updateProfile);
add('POST', '/api/me/password', api.changePassword);

add('GET', '/api/settings', api.getSettings);
add('PUT', '/api/settings', api.saveSettings);

add('GET', '/api/members', api.listMembers);
add('GET', '/api/members/public', api.publicMembers);
add('POST', '/api/members', api.createMember);
add('PUT', '/api/members/:id', api.updateMember);
add('POST', '/api/members/:id/passcode', api.resetPasscode);
add('POST', '/api/import/members', api.importMembers);
add('POST', '/api/import/roster', api.parseRoster);

add('GET', '/api/events', api.listEvents);
add('POST', '/api/events', api.createEvent);
add('GET', '/api/events/:id', api.getEvent);
add('PUT', '/api/events/:id', api.updateEvent);
add('DELETE', '/api/events/:id', api.deleteEvent);
add('GET', '/api/events/:id/qr', api.eventQr);
add('POST', '/api/events/:id/signup', api.signup);
add('POST', '/api/events/:id/withdraw', api.withdraw);
add('POST', '/api/events/:id/leave', api.applyLeave);
add('GET', '/api/events/:id/checkins', api.listCheckins);
add('POST', '/api/events/:id/roster', api.importRoster);
add('DELETE', '/api/events/:id/roster', api.clearRoster);
add('DELETE', '/api/events/:id/checkins/:cid', api.deleteCheckin);
add('GET', '/api/events/:id/attendance', api.attendanceDetail);
add('POST', '/api/events/:id/attendance', api.setAttendance);
add('GET', '/api/events/:id/export', api.exportAttendance, { csv: true });

add('GET', '/api/leaves', api.listLeaves);
add('POST', '/api/leaves/:id/review', api.reviewLeave);

add('GET', '/api/attendance', api.attendanceList);
add('GET', '/api/checkin/info', api.checkinInfo);
add('POST', '/api/checkin/submit', api.checkinSubmit);
add('GET', '/api/my', api.myData);
add('GET', '/api/dashboard', api.dashboard);

/* -------- 静态页面 -------- */
const PAGES = {
  '/': 'login.html',
  '/login': 'login.html',
  '/app': 'app.html',
  '/checkin': 'checkin.html'
};

function sendJSON(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 8 * 1024 * 1024) {
        reject(new api.HttpError(413, '请求内容过大'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (e) {
        reject(new api.HttpError(400, '请求格式错误'));
      }
    });
    req.on('error', reject);
  });
}

function serveStatic(req, res, pathname) {
  let file;
  if (PAGES[pathname]) {
    file = path.join(PUBLIC_DIR, PAGES[pathname]);
  } else {
    const safe = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
    file = path.join(PUBLIC_DIR, safe);
    if (!file.startsWith(PUBLIC_DIR)) {
      res.writeHead(403);
      return res.end('Forbidden');
    }
  }
  fs.readFile(file, (err, buf) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('页面不存在');
    }
    const ext = path.extname(file).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' ? 'no-store' : 'public, max-age=300'
    });
    res.end(buf);
  });
}

let ready = null;
function ensureReady() {
  if (!ready) ready = store.init();
  return ready;
}

async function handle(req, res) {
  await ensureReady();
  const url = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
  const pathname = decodeURIComponent(url.pathname);

  if (!pathname.startsWith('/api/')) return serveStatic(req, res, pathname);

  const match = routes.find((r) => r.method === req.method && r.regex.test(pathname));
  if (!match) return sendJSON(res, 404, { error: '接口不存在' });
  const m = pathname.match(match.regex);
  const params = {};
  match.keys.forEach((k, i) => (params[k] = decodeURIComponent(m[i + 1])));

  try {
    const body = ['POST', 'PUT', 'PATCH'].includes(req.method) ? await readBody(req) : {};
    const query = Object.fromEntries(url.searchParams.entries());
    const ctx = { req, res, params, query, body };
    const result = await match.handler(ctx);
    await store.flush();

    if (match.opts.csv && result && result.csv !== undefined) {
      res.writeHead(200, {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition':
          'attachment; filename="' + encodeURIComponent(result.filename || 'export.csv') + '"'
      });
      return res.end(result.csv);
    }

    if (ctx.pendingCookie) res.setHeader('Set-Cookie', ctx.pendingCookie);
    if (result && result.token) {
      res.setHeader(
        'Set-Cookie',
        'sid=' + result.token + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=43200'
      );
    }
    sendJSON(res, 200, result || { ok: true });
  } catch (err) {
    if (err instanceof api.HttpError) return sendJSON(res, err.status, { error: err.message });
    console.error('[error]', err);
    sendJSON(res, 500, { error: '服务器内部错误：' + err.message });
  }
}

module.exports = { handle, ensureReady };

// 本地直接运行时启动 HTTP 服务；部署到 Vercel 时只导出 handle
if (require.main === module) {
  ensureReady().then(() => {
    http.createServer(handle).listen(PORT, HOST, () => {
      const nets = os.networkInterfaces();
      const ips = [];
      Object.keys(nets).forEach((name) => {
        (nets[name] || []).forEach((n) => {
          if (n.family === 'IPv4' && !n.internal) ips.push(n.address);
        });
      });
      console.log('');
      console.log('  赛事服务中心（二处）多功能面板 已启动');
      console.log('  ------------------------------------------');
      console.log('  本机访问:   http://localhost:' + PORT);
      ips.forEach((ip) => console.log('  局域网访问: http://' + ip + ':' + PORT + '  （手机扫码需用此地址）'));
      console.log('  数据文件:   ' + store.DB_FILE);
      console.log('  云端存储:   ' + (process.env.UPSTASH_REDIS_REST_URL ? '已启用' : '未启用（仅本地文件）'));
      console.log('  默认账号:   主任 / admin123（最高权限管理员）');
      console.log('  默认密码:   干事 1234（登录后可自行修改）');
      console.log('');
    });
  });
}
