'use strict';

const os = require('os');
const store = require('./store');
const QRCode = require('qrcode');
const XLSX = require('xlsx');

const SESSION_TTL = 1000 * 60 * 60 * 12; // 12 小时

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/* ---------------- 基础工具 ---------------- */

const norm = (s) => String(s || '').replace(/\s+/g, '').trim();

function db() {
  return store.data();
}

function publicMember(m) {
  return {
    id: m.id,
    name: m.name,
    team: m.team,
    role: m.role,
    active: m.active !== false,
    passcode: m.passcode,
    createdAt: m.createdAt
  };
}

const ROLE_LABEL = { owner: '最高权限管理员', admin: '二级管理员', member: '干事' };

function isAdminRole(role) {
  return role === 'owner' || role === 'admin';
}

function currentAccount(session) {
  const m = db().members.find((x) => x.id === session.memberId);
  if (!m || m.active === false) throw new HttpError(401, '账号已停用，请重新登录');
  return m;
}

function parseCookies(req) {
  const raw = req.headers.cookie || '';
  const out = {};
  raw.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx > -1) out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  });
  return out;
}

function getSession(ctx) {
  const token = parseCookies(ctx.req).sid;
  if (!token) return null;
  const s = db().sessions[token];
  if (!s) return null;
  if (s.exp < Date.now()) {
    delete db().sessions[token];
    store.save();
    return null;
  }
  return Object.assign({ token }, s);
}

function requireAuth(ctx) {
  const s = getSession(ctx);
  if (!s) throw new HttpError(401, '登录已过期，请重新登录');
  return s;
}

function requireAdmin(ctx) {
  const s = requireAuth(ctx);
  if (!isAdminRole(s.role)) throw new HttpError(403, '仅管理员可操作');
  return s;
}

function requireOwner(ctx) {
  const s = requireAdmin(ctx);
  if (s.role !== 'owner') throw new HttpError(403, '该操作仅限最高权限管理员');
  return s;
}

function requireMember(ctx) {
  const s = requireAuth(ctx);
  if (s.role !== 'member') throw new HttpError(403, '请使用干事账号登录');
  return s;
}

function createSession(payload) {
  const token = store.uid('s') + require('crypto').randomBytes(8).toString('hex');
  db().sessions[token] = Object.assign({}, payload, { exp: Date.now() + SESSION_TTL });
  store.save();
  return token;
}

function lanAddress(req) {
  const settings = db().settings;
  if (settings.publicBaseUrl) return settings.publicBaseUrl.replace(/\/$/, '');
  const proto = (req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim();
  const host = req.headers.host || '';
  if (host && !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host)) {
    return proto + '://' + host;
  }
  let ip = '';
  const nets = os.networkInterfaces();
  Object.keys(nets).forEach((name) => {
    (nets[name] || []).forEach((n) => {
      if (n.family === 'IPv4' && !n.internal && !ip) ip = n.address;
    });
  });
  const port = (host.split(':')[1] || process.env.PORT || 5173);
  return proto + '://' + (ip || 'localhost') + ':' + port;
}

/* ---------------- 事件工具 ---------------- */

function findEvent(id) {
  const e = db().events.find((x) => x.id === id);
  if (!e) throw new HttpError(404, '活动/会议不存在');
  return e;
}

function myLatestSignup(eventId, memberId) {
  const list = db().signups.filter((s) => s.eventId === eventId && s.memberId === memberId);
  return list.length ? list[list.length - 1] : null;
}

function signupCount(eventId) {
  const signed = db().signups.filter((s) => s.eventId === eventId && s.status === 'signed');
  return new Set(signed.map((s) => s.memberId)).size;
}

function myLeave(eventId, memberId) {
  const list = db().leaves.filter((l) => l.eventId === eventId && l.memberId === memberId);
  return list.length ? list[list.length - 1] : null;
}

function findCheckin(eventId, member) {
  return db().checkins.find(
    (c) =>
      c.eventId === eventId &&
      ((c.memberId && c.memberId === member.id) ||
        (!c.memberId && norm(c.name) === norm(member.name) && c.team === member.team))
  );
}

function resolveMemberByName(name, team) {
  const n = norm(name);
  return db().members.find(
    (m) => m.active !== false && norm(m.name) === n && (!team || m.team === team)
  );
}

function checkinState(event) {
  const cfg = event.checkin || {};
  if (!cfg.enabled) return { open: false, reason: '该活动未开启扫码签到' };
  if (cfg.forceOpen) return { open: true, reason: '扫码签到进行中' };
  const start = store.eventStart(event);
  const end = store.eventEnd(event);
  const now = new Date();
  const before = Number(cfg.beforeMinutes ?? db().settings.checkinBeforeMinutes ?? 30);
  const after = Number(cfg.afterMinutes ?? db().settings.checkinAfterMinutes ?? 60);
  if (start && now < new Date(start.getTime() - before * 60000)) {
    return { open: false, reason: '签到尚未开始（' + fmtTime(start) + ' 前 ' + before + ' 分钟开放）' };
  }
  if (end && now > new Date(end.getTime() + after * 60000)) {
    return { open: false, reason: '签到已结束' };
  }
  return { open: true, reason: '扫码签到进行中' };
}

function fmtTime(d) {
  const p = (n) => String(n).padStart(2, '0');
  return p(d.getHours()) + ':' + p(d.getMinutes());
}

function allowedTeams(event) {
  const cfg = event.checkin || {};
  if (cfg.scope === 'teams' && Array.isArray(cfg.teams) && cfg.teams.length) return cfg.teams;
  return db().settings.teams;
}

function rosterTeams(event) {
  const out = [];
  (event.roster || []).forEach((r) => {
    const t = String(r.team || '').trim();
    if (t && !out.includes(t)) out.push(t);
  });
  return out;
}

// 签到可选团队：系统团队 + 名单中的团队（名单可能来自外部单位 / 项目团队）
function checkinTeams(event) {
  const base = allowedTeams(event);
  return base.concat(rosterTeams(event).filter((t) => !base.includes(t)));
}

function attendanceRows(event) {
  const members = db().members.filter((m) => m.active !== false && m.role === 'member');
  const end = store.eventEnd(event);
  const grace = Number(
    (event.checkin && event.checkin.lateGraceMinutes) ?? db().settings.lateGraceMinutes ?? 10
  );
  const past = end ? new Date() > end : false;
  return members.map((m) => {
    const checkin = findCheckin(event.id, m);
    const leave = myLeave(event.id, m.id);
    const override = db()
      .overrides.filter((o) => o.eventId === event.id && o.memberId === m.id)
      .pop();
    let status = 'absent';
    if (leave && leave.status === 'approved') status = 'leave';
    else if (checkin) status = checkin.late ? 'late' : 'present';
    else if (!past) status = 'pending';
    let source = 'auto';
    if (override && override.status) {
      status = override.status;
      source = 'manual';
    }
    return {
      memberId: m.id,
      name: m.name,
      team: m.team,
      status,
      source,
      lateMinutes: checkin && checkin.late ? checkin.lateMinutes : 0,
      checkinAt: checkin ? checkin.at : null,
      checkinName: checkin ? checkin.name : null,
      leaveReason: leave && leave.status === 'approved' ? leave.reason : null,
      grace
    };
  });
}

function eventPublic(e) {
  return {
    id: e.id,
    title: e.title,
    type: e.type,
    date: e.date,
    startTime: e.startTime,
    endTime: e.endTime,
    location: e.location,
    description: e.description,
    capacity: e.capacity || 0,
    signupDeadline: e.signupDeadline || '',
    status: e.status || 'open',
    allowWithdraw: e.allowWithdraw !== false,
    rosterCount: (e.roster || []).length,
    createdAt: e.createdAt
  };
}

function eventForMember(e, memberId) {
  const base = eventPublic(e);
  const signup = myLatestSignup(e.id, memberId);
  const leave = myLeave(e.id, memberId);
  const member = db().members.find((x) => x.id === memberId);
  const checkin = member ? findCheckin(e.id, member) : null;
  return Object.assign(base, {
    signupStatus: signup ? signup.status : 'none',
    signupAt: signup ? signup.signedAt : null,
    withdrawAt: signup && signup.status === 'withdrawn' ? signup.withdrawnAt : null,
    withdrawReason: signup ? signup.withdrawReason : null,
    leaveStatus: leave ? leave.status : 'none',
    leaveReason: leave ? leave.reason : null,
    checkedIn: !!checkin,
    checkinAt: checkin ? checkin.at : null,
    late: checkin ? !!checkin.late : false,
    signedCount: signupCount(e.id),
    checkinCount: db().checkins.filter((c) => c.eventId === e.id).length,
    checkinEnabled: !!(e.checkin && e.checkin.enabled),
    attendance: attendanceStatusOf(e, memberId)
  });
}

function attendanceStatusOf(e, memberId) {
  const rows = attendanceRows(e);
  const row = rows.find((r) => r.memberId === memberId);
  return row ? row.status : null;
}

/* ---------------- 登录 ---------------- */

function login(ctx) {
  const { role, memberId, passcode } = ctx.body || {};
  const wantAdmin = role === 'admin';
  if (!wantAdmin && role !== 'member') throw new HttpError(400, '请选择登录身份');
  const m = db().members.find((x) => x.id === memberId);
  if (!m || m.active === false) throw new HttpError(400, '账号不存在或已停用，请联系管理员');
  if (wantAdmin ? !isAdminRole(m.role) : m.role !== 'member') {
    throw new HttpError(400, wantAdmin ? '该账号不是管理员账号' : '该账号不是干事账号');
  }
  if (String(passcode || '') !== String(m.passcode || '')) {
    throw new HttpError(400, '密码不正确');
  }
  const token = createSession({ role: m.role, memberId: m.id, name: m.name, team: m.team });
  store.log('登录', m.name + (wantAdmin ? ' 管理员端登录' : ' 干事端登录'));
  store.save();
  return { ok: true, token, role: m.role };
}

function logout(ctx) {
  const s = getSession(ctx);
  if (s) {
    delete db().sessions[s.token];
    store.save();
  }
  return { ok: true };
}

function me(ctx) {
  const s = requireAuth(ctx);
  const m = currentAccount(s);
  const settings = db().settings;
  const account = publicMember(m);
  account.roleLabel = ROLE_LABEL[m.role] || m.role;
  return {
    role: m.role,
    isAdmin: isAdminRole(m.role),
    isOwner: m.role === 'owner',
    account,
    member: m.role === 'member' ? account : null,
    centerName: settings.centerName,
    teams: settings.teams
  };
}

function updateProfile(ctx) {
  const s = requireAuth(ctx);
  const m = currentAccount(s);
  const name = String((ctx.body || {}).name || '').trim();
  if (!name) throw new HttpError(400, '请填写名称');
  if (db().members.some((x) => x.id !== m.id && x.active !== false && norm(x.name) === norm(name))) {
    throw new HttpError(400, '该名称已被其他账号使用');
  }
  m.name = name;
  s.name = name;
  Object.keys(db().sessions).forEach((k) => {
    if (db().sessions[k].memberId === m.id) db().sessions[k].name = name;
  });
  store.save();
  return { ok: true, account: publicMember(m) };
}

function changePassword(ctx) {
  const s = requireAuth(ctx);
  const m = currentAccount(s);
  const { oldPasscode, newPasscode } = ctx.body || {};
  if (String(oldPasscode || '') !== String(m.passcode || '')) {
    throw new HttpError(400, '原密码不正确');
  }
  if (!newPasscode || String(newPasscode).length < 4) {
    throw new HttpError(400, '新密码至少 4 位');
  }
  m.passcode = String(newPasscode);
  store.log('账号', m.name + ' 修改了登录密码');
  store.save();
  return { ok: true };
}

/* ---------------- 设置 ---------------- */

function getSettings(ctx) {
  requireAdmin(ctx);
  const s = db().settings;
  return Object.assign({}, s, { lanBase: lanAddress(ctx.req) });
}

function saveSettings(ctx) {
  requireAdmin(ctx);
  const body = ctx.body || {};
  const s = db().settings;
  if (typeof body.centerName === 'string' && body.centerName.trim()) s.centerName = body.centerName.trim();
  if (Array.isArray(body.teams)) {
    const teams = body.teams.map((t) => String(t).trim()).filter(Boolean);
    if (teams.length) s.teams = Array.from(new Set(teams));
  }
  ['lateGraceMinutes', 'checkinBeforeMinutes', 'checkinAfterMinutes'].forEach((k) => {
    if (body[k] !== undefined && body[k] !== '' && !isNaN(Number(body[k]))) {
      s[k] = Math.max(0, Number(body[k]));
    }
  });
  if (typeof body.publicBaseUrl === 'string') s.publicBaseUrl = body.publicBaseUrl.trim();
  if (typeof body.defaultPasscode === 'string' && body.defaultPasscode.trim()) {
    s.defaultPasscode = body.defaultPasscode.trim();
  }
  store.log('设置', '更新系统设置');
  store.save();
  return { ok: true, settings: s };
}

/* ---------------- 账号管理 ---------------- */

function listMembers(ctx) {
  const s = requireAdmin(ctx);
  const members = db().members.map((m) => {
    const item = publicMember(m);
    item.roleLabel = ROLE_LABEL[m.role] || m.role;
    // 二级管理员看不到最高权限管理员的密码
    if (s.role !== 'owner' && m.role === 'owner') item.passcode = '••••••';
    return item;
  });
  return { members, teams: db().settings.teams, isOwner: s.role === 'owner', myId: s.memberId };
}

function publicMembers(ctx) {
  const d = db();
  return {
    centerName: d.settings.centerName,
    teams: d.settings.teams,
    admins: d.members
      .filter((m) => m.active !== false && isAdminRole(m.role))
      .map((m) => ({ id: m.id, name: m.name, roleLabel: ROLE_LABEL[m.role] })),
    members: d.members
      .filter((m) => m.active !== false && m.role === 'member')
      .map((m) => ({ id: m.id, name: m.name, team: m.team }))
  };
}

function createMember(ctx) {
  const s = requireAdmin(ctx);
  const { name, team, role } = ctx.body || {};
  if (!name || !String(name).trim()) throw new HttpError(400, '请填写姓名');
  const targetRole = role === 'owner' || role === 'admin' ? role : 'member';
  if (isAdminRole(targetRole) && s.role !== 'owner') {
    throw new HttpError(403, '二级管理员无法添加管理员账号');
  }
  if (targetRole === 'member' && !team) throw new HttpError(400, '请选择所属团队');
  if (db().members.some((m) => m.active !== false && norm(m.name) === norm(name))) {
    throw new HttpError(400, '该名称已被占用');
  }
  const m = {
    id: store.uid('m'),
    name: String(name).trim(),
    team: targetRole === 'member' ? team : '',
    role: targetRole,
    passcode: String((ctx.body || {}).passcode || db().settings.defaultPasscode || '1234'),
    active: true,
    createdAt: store.nowISO()
  };
  db().members.push(m);
  store.log('账号', '新增账号 ' + m.name + '（' + ROLE_LABEL[m.role] + '）');
  store.save();
  return { ok: true, member: publicMember(m) };
}

function updateMember(ctx) {
  const s = requireAdmin(ctx);
  const m = db().members.find((x) => x.id === ctx.params.id);
  if (!m) throw new HttpError(404, '账号不存在');
  const { name, team, role, active, passcode } = ctx.body || {};
  const owners = db().members.filter((x) => x.role === 'owner' && x.active !== false);
  const isLastOwner = m.role === 'owner' && owners.length <= 1;

  if (m.role === 'owner' && s.role !== 'owner') {
    throw new HttpError(403, '二级管理员无法修改最高权限账号');
  }
  if ((role === 'owner' || role === 'admin') && s.role !== 'owner') {
    throw new HttpError(403, '二级管理员无法设置管理员权限');
  }
  if (isLastOwner && ((role && role !== 'owner') || active === false)) {
    throw new HttpError(400, '系统需保留至少一个最高权限管理员');
  }
  if (name && String(name).trim()) {
    const nn = String(name).trim();
    if (db().members.some((x) => x.id !== m.id && x.active !== false && norm(x.name) === norm(nn))) {
      throw new HttpError(400, '该名称已被占用');
    }
    m.name = nn;
  }
  if (team !== undefined && m.role === 'member') m.team = team;
  if (role === 'owner' || role === 'admin' || role === 'member') m.role = role;
  if (typeof active === 'boolean') m.active = active;
  if (passcode) m.passcode = String(passcode);
  Object.keys(db().sessions).forEach((k) => {
    if (db().sessions[k].memberId === m.id) db().sessions[k].role = m.role;
  });
  store.log('账号', '更新账号 ' + m.name);
  store.save();
  return { ok: true, member: publicMember(m) };
}

function resetPasscode(ctx) {
  const s = requireAdmin(ctx);
  const m = db().members.find((x) => x.id === ctx.params.id);
  if (!m) throw new HttpError(404, '账号不存在');
  if ((m.role === 'owner' || m.role === 'admin') && s.role !== 'owner') {
    throw new HttpError(403, '二级管理员无法重置管理员密码');
  }
  m.passcode = String((ctx.body || {}).passcode || db().settings.defaultPasscode || '1234');
  store.log('账号', '重置 ' + m.name + ' 的密码');
  store.save();
  return { ok: true, passcode: m.passcode };
}

/* ---------------- Excel 导入 ---------------- */

function readSheet(base64, filename) {
  const buf = Buffer.from(String(base64 || '').replace(/^data:[^,]*,/, ''), 'base64');
  if (!buf.length) throw new HttpError(400, '文件内容为空');
  let wb;
  if (/\.csv$/i.test(filename || '')) {
    wb = XLSX.read(buf.toString('utf8'), { type: 'string' });
  } else {
    wb = XLSX.read(buf, { type: 'buffer' });
  }
  const ws = wb.Sheets[wb.SheetNames[0]];
  if (!ws) throw new HttpError(400, '表格中没有工作表');
  return XLSX.utils.sheet_to_json(ws, { header: 1, blankrows: false, defval: '' });
}

function importMembers(ctx) {
  const s = requireAdmin(ctx);
  const { file, filename } = ctx.body || {};
  const rows = readSheet(file, filename);
  if (!rows.length) throw new HttpError(400, '表格没有数据');
  const header = rows[0].map((c) => String(c).trim());
  const hasHeader = header.some((h) => /姓名|团队|部门|身份|权限|密码|口令/.test(h));
  const idx = (names, fallback) => {
    if (!hasHeader) return fallback;
    for (const n of names) {
      const i = header.findIndex((h) => h.includes(n));
      if (i > -1) return i;
    }
    return -1;
  };
  const iName = idx(['姓名', '名字'], 0);
  const iTeam = idx(['团队', '部门', '组别'], 1);
  const iRole = idx(['身份', '权限', '角色'], -1);
  const iPwd = idx(['密码', '口令'], -1);

  const created = [];
  const skipped = [];
  rows.slice(hasHeader ? 1 : 0).forEach((row, n) => {
    const name = String(row[iName] || '').trim();
    if (!name) return;
    const team = String((iTeam > -1 ? row[iTeam] : '') || '').trim() || db().settings.teams[0];
    const roleText = String((iRole > -1 ? row[iRole] : '') || '').trim();
    const role = /最高|主任|主管/.test(roleText) ? 'owner' : /管理|admin/i.test(roleText) ? 'admin' : 'member';
    if (isAdminRole(role) && s.role !== 'owner') {
      skipped.push({ row: n + (hasHeader ? 2 : 1), name, reason: '二级管理员无法导入管理员' });
      return;
    }
    if (db().members.some((m) => m.active !== false && norm(m.name) === norm(name))) {
      skipped.push({ row: n + (hasHeader ? 2 : 1), name, reason: '同名账号已存在' });
      return;
    }
    const m = {
      id: store.uid('m'),
      name,
      team: role === 'member' ? team : '',
      role,
      passcode: String((iPwd > -1 ? row[iPwd] : '') || db().settings.defaultPasscode || '1234'),
      active: true,
      createdAt: store.nowISO()
    };
    db().members.push(m);
    created.push(publicMember(m));
  });
  store.log('导入', '批量导入账号 ' + created.length + ' 个');
  store.save();
  return { ok: true, created, skipped, total: created.length };
}

function parseRosterRows(rows) {
  if (!rows.length) throw new HttpError(400, '表格没有数据');
  const header = rows[0].map((c) => String(c).trim());
  const hasHeader = header.some((h) => /姓名|团队|部门|组别/.test(h));
  const idx = (names, fallback) => {
    if (!hasHeader) return fallback;
    for (const n of names) {
      const i = header.findIndex((h) => h.includes(n));
      if (i > -1) return i;
    }
    return -1;
  };
  const iName = idx(['姓名', '名字'], 0);
  const iTeam = idx(['团队', '部门', '组别'], 1);
  const roster = [];
  rows.slice(hasHeader ? 1 : 0).forEach((row) => {
    const name = String(row[iName] || '').trim();
    if (!name) return;
    const team = String((iTeam > -1 ? row[iTeam] : '') || '').trim();
    const exist = roster.find((r) => norm(r.name) === norm(name) && r.team === team);
    if (!exist) roster.push({ name, team });
  });
  if (!roster.length) throw new HttpError(400, '表格里没有解析到姓名，请检查第一列是否为姓名');
  return roster;
}

function teamsOfRoster(roster) {
  return rosterTeams({ roster });
}

// 只解析不上库：供活动表单在保存前预载名单
function parseRoster(ctx) {
  requireAdmin(ctx);
  const { file, filename } = ctx.body || {};
  const roster = parseRosterRows(readSheet(file, filename));
  return { ok: true, roster, teams: teamsOfRoster(roster) };
}

function importRoster(ctx) {
  requireAdmin(ctx);
  const e = findEvent(ctx.params.id);
  const { file, filename } = ctx.body || {};
  const roster = parseRosterRows(readSheet(file, filename));
  e.roster = roster;
  const teams = teamsOfRoster(roster);
  store.log('签到', '导入签到名单 ' + roster.length + ' 人（' + teams.length + ' 个团队）：' + e.title);
  store.save();
  return { ok: true, roster, teams };
}

function clearRoster(ctx) {
  requireAdmin(ctx);
  const e = findEvent(ctx.params.id);
  e.roster = [];
  store.save();
  return { ok: true };
}

/* ---------------- 活动 ---------------- */

function normalizeEventPayload(body) {
  const out = {};
  ['title', 'type', 'date', 'startTime', 'endTime', 'location', 'description', 'status', 'signupDeadline'].forEach(
    (k) => {
      if (body[k] !== undefined) out[k] = typeof body[k] === 'string' ? body[k].trim() : body[k];
    }
  );
  if (body.capacity !== undefined) out.capacity = Math.max(0, Number(body.capacity) || 0);
  if (body.allowWithdraw !== undefined) out.allowWithdraw = !!body.allowWithdraw;
  if (Array.isArray(body.roster)) {
    const roster = [];
    body.roster.forEach((r) => {
      const name = String((r && r.name) || '').trim();
      if (!name) return;
      const team = String((r && r.team) || '').trim();
      if (!roster.some((x) => norm(x.name) === norm(name) && x.team === team)) roster.push({ name, team });
    });
    out.roster = roster;
  }
  if (body.checkin && typeof body.checkin === 'object') out.checkin = body.checkin;
  return out;
}

function listEvents(ctx) {
  const s = requireAuth(ctx);
  const list = db()
    .events.slice()
    .sort((a, b) => (a.date + (a.startTime || '')).localeCompare(b.date + (b.startTime || '')))
    .reverse();
  if (isAdminRole(s.role)) {
    return {
      events: list.map((e) =>
        Object.assign(eventPublic(e), {
          signedCount: signupCount(e.id),
          checkinCount: db().checkins.filter((c) => c.eventId === e.id).length,
          leavePending: db().leaves.filter((l) => l.eventId === e.id && l.status === 'pending').length,
          rosterCount: (e.roster || []).length,
          checkinState: checkinState(e)
        })
      )
    };
  }
  return { events: list.filter((e) => e.status !== 'draft').map((e) => eventForMember(e, s.memberId)) };
}

function createEvent(ctx) {
  const s = requireAdmin(ctx);
  const payload = normalizeEventPayload(ctx.body || {});
  if (!payload.title) throw new HttpError(400, '请填写活动名称');
  if (!payload.date) throw new HttpError(400, '请选择活动日期');
  const checkin = Object.assign(
    {
      enabled: true,
      scope: 'all',
      teams: [],
      oneTime: true,
      lateGraceMinutes: db().settings.lateGraceMinutes,
      beforeMinutes: db().settings.checkinBeforeMinutes,
      afterMinutes: db().settings.checkinAfterMinutes,
      forceOpen: false
    },
    payload.checkin || {},
    { key: require('crypto').randomBytes(8).toString('hex') }
  );
  const event = {
    id: store.uid('e'),
    title: payload.title,
    type: payload.type === 'meeting' ? 'meeting' : 'activity',
    date: payload.date,
    startTime: payload.startTime || '',
    endTime: payload.endTime || '',
    location: payload.location || '',
    description: payload.description || '',
    capacity: payload.capacity || 0,
    signupDeadline: payload.signupDeadline || '',
    status: payload.status || 'open',
    allowWithdraw: payload.allowWithdraw !== false,
    roster: payload.roster || [],
    checkin,
    createdBy: s.name,
    createdAt: store.nowISO()
  };
  db().events.push(event);
  store.log('活动', '创建 ' + event.title);
  store.save();
  return { ok: true, event: eventPublic(event) };
}

function updateEvent(ctx) {
  requireAdmin(ctx);
  const e = findEvent(ctx.params.id);
  const payload = normalizeEventPayload(ctx.body || {});
  Object.keys(payload).forEach((k) => {
    if (k === 'checkin') return;
    e[k] = payload[k];
  });
  if (payload.checkin) {
    const merged = Object.assign({}, e.checkin, payload.checkin);
    if (!merged.key) merged.key = require('crypto').randomBytes(8).toString('hex');
    e.checkin = merged;
  }
  store.log('活动', '更新 ' + e.title);
  store.save();
  return { ok: true, event: eventPublic(e) };
}

function deleteEvent(ctx) {
  requireAdmin(ctx);
  const d = db();
  const idx = d.events.findIndex((x) => x.id === ctx.params.id);
  if (idx < 0) throw new HttpError(404, '活动不存在');
  const [removed] = d.events.splice(idx, 1);
  d.signups = d.signups.filter((s) => s.eventId !== removed.id);
  d.checkins = d.checkins.filter((c) => c.eventId !== removed.id);
  d.leaves = d.leaves.filter((l) => l.eventId !== removed.id);
  d.overrides = d.overrides.filter((o) => o.eventId !== removed.id);
  store.log('活动', '删除 ' + removed.title);
  store.save();
  return { ok: true };
}

function getEvent(ctx) {
  requireAdmin(ctx);
  const e = findEvent(ctx.params.id);
  const signups = db()
    .signups.filter((s) => s.eventId === e.id)
    .map((s) => {
      const m = db().members.find((x) => x.id === s.memberId);
      return Object.assign({}, s, { memberName: m ? m.name : s.memberName, team: m ? m.team : s.team });
    });
  const checkins = db()
    .checkins.filter((c) => c.eventId === e.id)
    .sort((a, b) => (a.at < b.at ? 1 : -1));
  const leaves = db().leaves.filter((l) => l.eventId === e.id);
  const rows = attendanceRows(e);
  const summary = {
    signed: signupCount(e.id),
    checkins: checkins.length,
    present: rows.filter((r) => r.status === 'present').length,
    late: rows.filter((r) => r.status === 'late').length,
    leave: rows.filter((r) => r.status === 'leave').length,
    absent: rows.filter((r) => r.status === 'absent').length,
    pending: rows.filter((r) => r.status === 'pending').length
  };
  return {
    event: Object.assign(eventPublic(e), {
      checkin: e.checkin,
      checkinState: checkinState(e),
      allowWithdraw: e.allowWithdraw !== false,
      roster: e.roster || [],
      qrUrl: qrLink(ctx.req, e)
    }),
    signups,
    checkins,
    leaves,
    attendance: rows,
    summary
  };
}

function qrLink(req, event) {
  const cfg = event.checkin || {};
  return lanAddress(req) + '/checkin?e=' + event.id + '&k=' + (cfg.key || '');
}

async function eventQr(ctx) {
  requireAdmin(ctx);
  const e = findEvent(ctx.params.id);
  if (!e.checkin || !e.checkin.enabled) throw new HttpError(400, '请先开启扫码签到');
  const url = qrLink(ctx.req, e);
  const svg = await QRCode.toString(url, { type: 'svg', margin: 1, width: 320 });
  return { ok: true, title: e.title, url, svg, state: checkinState(e) };
}

/* ---------------- 报名 / 退出 / 请假 ---------------- */

function signup(ctx) {
  const s = requireMember(ctx);
  const e = findEvent(ctx.params.id);
  if (e.status !== 'open') throw new HttpError(400, '报名通道已关闭');
  if (e.signupDeadline && new Date(e.signupDeadline.replace(' ', 'T')) < new Date()) {
    throw new HttpError(400, '已过报名截止时间');
  }
  const latest = myLatestSignup(e.id, s.memberId);
  if (latest && latest.status === 'signed') throw new HttpError(400, '你已报名该活动');
  if (e.capacity > 0 && signupCount(e.id) >= e.capacity) throw new HttpError(400, '报名人数已满');
  const m = db().members.find((x) => x.id === s.memberId);
  const rec = {
    id: store.uid('sg'),
    eventId: e.id,
    memberId: s.memberId,
    memberName: m ? m.name : s.name,
    team: m ? m.team : s.team,
    status: 'signed',
    signedAt: store.nowISO(),
    withdrawnAt: null,
    withdrawReason: null
  };
  db().signups.push(rec);
  store.log('报名', (rec.memberName || '') + ' 报名 ' + e.title);
  store.save();
  return { ok: true, event: eventForMember(e, s.memberId) };
}

function withdraw(ctx) {
  const s = requireMember(ctx);
  const e = findEvent(ctx.params.id);
  if (e.allowWithdraw === false) {
    throw new HttpError(400, '该活动报名后不允许退出，如需请假请提交请假申请');
  }
  const latest = myLatestSignup(e.id, s.memberId);
  if (!latest || latest.status !== 'signed') throw new HttpError(400, '你当前没有可退出的报名');
  latest.status = 'withdrawn';
  latest.withdrawnAt = store.nowISO();
  latest.withdrawReason = String((ctx.body || {}).reason || '').trim();
  store.log('报名', (latest.memberName || '') + ' 退出 ' + e.title);
  store.save();
  return { ok: true, event: eventForMember(e, s.memberId) };
}

function applyLeave(ctx) {
  const s = requireMember(ctx);
  const e = findEvent(ctx.params.id);
  const reason = String((ctx.body || {}).reason || '').trim();
  if (!reason) throw new HttpError(400, '请填写请假事由');
  const latest = myLeave(e.id, s.memberId);
  if (latest && latest.status === 'pending') throw new HttpError(400, '你的请假申请正在审核中');
  const m = db().members.find((x) => x.id === s.memberId);
  db().leaves.push({
    id: store.uid('lv'),
    eventId: e.id,
    memberId: s.memberId,
    name: m ? m.name : s.name,
    team: m ? m.team : s.team,
    reason,
    status: 'pending',
    appliedAt: store.nowISO(),
    reviewedAt: null
  });
  store.log('请假', (m ? m.name : '') + ' 申请请假：' + e.title);
  store.save();
  return { ok: true };
}

function reviewLeave(ctx) {
  requireAdmin(ctx);
  const lv = db().leaves.find((l) => l.id === ctx.params.id);
  if (!lv) throw new HttpError(404, '请假记录不存在');
  const status = (ctx.body || {}).status;
  if (status !== 'approved' && status !== 'rejected') throw new HttpError(400, '审核结果无效');
  lv.status = status;
  lv.reviewedAt = store.nowISO();
  lv.reviewNote = String((ctx.body || {}).note || '').trim();
  store.log('请假', '审核 ' + lv.name + ' 的请假为' + (status === 'approved' ? '通过' : '驳回'));
  store.save();
  return { ok: true };
}

function listLeaves(ctx) {
  requireAdmin(ctx);
  const list = db()
    .leaves.slice()
    .sort((a, b) => (a.appliedAt < b.appliedAt ? 1 : -1))
    .map((l) => {
      const e = db().events.find((x) => x.id === l.eventId);
      return Object.assign({}, l, { eventTitle: e ? e.title : '（已删除活动）', eventDate: e ? e.date : '' });
    });
  return { leaves: list };
}

/* ---------------- 扫码签到 ---------------- */

function checkinInfo(ctx) {
  const e = db().events.find((x) => x.id === ctx.query.e);
  if (!e) throw new HttpError(404, '签到链接无效');
  const cfg = e.checkin || {};
  if (!cfg.key || cfg.key !== ctx.query.k) throw new HttpError(403, '签到二维码已失效，请联系负责人重新生成');
  const st = checkinState(e);
  return {
    ok: true,
    event: {
      id: e.id,
      title: e.title,
      type: e.type,
      date: e.date,
      startTime: e.startTime,
      endTime: e.endTime,
      location: e.location
    },
    open: st.open,
    reason: st.reason,
    oneTime: cfg.oneTime !== false,
    scope: cfg.scope || 'all',
    teams: checkinTeams(e),
    roster: (e.roster || []).map((r) => ({ name: r.name, team: r.team })),
    centerName: db().settings.centerName
  };
}

function checkinSubmit(ctx) {
  const body = ctx.body || {};
  const e = db().events.find((x) => x.id === body.eventId);
  if (!e) throw new HttpError(404, '签到链接无效');
  const cfg = e.checkin || {};
  if (!cfg.key || cfg.key !== body.k) throw new HttpError(403, '签到二维码已失效');
  const st = checkinState(e);
  if (!st.open) throw new HttpError(400, st.reason);
  const name = String(body.name || '').trim();
  let team = String(body.team || '').trim();
  if (!name) throw new HttpError(400, '请填写姓名');
  if (!team) throw new HttpError(400, '请选择所属团队');
  const teams = checkinTeams(e);
  if (!teams.includes(team)) throw new HttpError(400, '该团队不在本次签到范围内');

  if ((e.roster || []).length) {
    const hit = e.roster.find((r) => norm(r.name) === norm(name) && (!r.team || r.team === team));
    if (!hit) {
      const sameName = e.roster.filter((r) => norm(r.name) === norm(name));
      if (sameName.length) {
        throw new HttpError(
          400,
          '该姓名在名单中属于「' + sameName.map((r) => r.team || '未分组').join('、') + '」，请重新选择团队'
        );
      }
      throw new HttpError(400, '你不在本次签到名单中，请联系现场负责人');
    }
    if (hit.team) team = hit.team;
  }

  const matched = resolveMemberByName(name, team);
  if (cfg.scope === 'teams' && matched && !teams.includes(matched.team)) {
    throw new HttpError(400, '你所在的团队不在本次签到范围');
  }
  if (cfg.scope === 'signups') {
    const okSignup = db().signups.some(
      (s) =>
        s.eventId === e.id &&
        s.status === 'signed' &&
        (s.memberId === (matched && matched.id) || (!matched && norm(s.memberName || s.name) === norm(name)))
    );
    if (!okSignup) throw new HttpError(400, '本次签到仅限已报名人员，你不在报名名单中');
  }

  const dup = db().checkins.find(
    (c) =>
      c.eventId === e.id &&
      ((matched && c.memberId === matched.id) ||
        (norm(c.name) === norm(name) && c.team === team))
  );
  if (dup && cfg.oneTime !== false) {
    const t = new Date(dup.at);
    const p = (n) => String(n).padStart(2, '0');
    throw new HttpError(409, '你已于 ' + p(t.getHours()) + ':' + p(t.getMinutes()) + ' 完成签到，每人限签一次');
  }

  const start = store.eventStart(e);
  const grace = Number(cfg.lateGraceMinutes ?? db().settings.lateGraceMinutes ?? 10);
  const now = new Date();
  const late = start ? now.getTime() > start.getTime() + grace * 60000 : false;
  const lateMinutes = late ? store.minutesBetween(start, now) : 0;

  const rec = {
    id: store.uid('ck'),
    eventId: e.id,
    name,
    team,
    memberId: matched ? matched.id : null,
    at: now.toISOString(),
    late,
    lateMinutes,
    ip: (ctx.req.headers['x-forwarded-for'] || ctx.req.socket.remoteAddress || '').toString()
  };
  db().checkins.push(rec);

  // 若该干事已请假且签到成功，保留请假记录，由管理员在考勤中确认
  store.log('签到', name + '（' + team + '）签到 ' + e.title + (late ? '（迟到 ' + lateMinutes + ' 分钟）' : ''));
  store.save();
  return {
    ok: true,
    late,
    lateMinutes,
    at: rec.at,
    message: late ? '签到成功，本次记为迟到 ' + lateMinutes + ' 分钟' : '签到成功',
    matched: !!matched,
    event: { title: e.title, date: e.date, startTime: e.startTime }
  };
}

function listCheckins(ctx) {
  requireAdmin(ctx);
  const e = findEvent(ctx.params.id);
  const rows = db()
    .checkins.filter((c) => c.eventId === e.id)
    .sort((a, b) => (a.at < b.at ? 1 : -1));
  return { checkins: rows };
}

function deleteCheckin(ctx) {
  requireAdmin(ctx);
  const d = db();
  const idx = d.checkins.findIndex((c) => c.id === ctx.params.cid);
  if (idx < 0) throw new HttpError(404, '签到记录不存在');
  d.checkins.splice(idx, 1);
  store.save();
  return { ok: true };
}

/* ---------------- 考勤 ---------------- */

function attendanceList(ctx) {
  requireAdmin(ctx);
  const events = db()
    .events.slice()
    .sort((a, b) => (a.date < b.date ? 1 : -1));
  return {
    events: events.map((e) => {
      const rows = attendanceRows(e);
      return {
        id: e.id,
        title: e.title,
        type: e.type,
        date: e.date,
        startTime: e.startTime,
        endTime: e.endTime,
        location: e.location,
        present: rows.filter((r) => r.status === 'present').length,
        late: rows.filter((r) => r.status === 'late').length,
        leave: rows.filter((r) => r.status === 'leave').length,
        absent: rows.filter((r) => r.status === 'absent').length,
        pending: rows.filter((r) => r.status === 'pending').length,
        total: rows.length
      };
    })
  };
}

function attendanceDetail(ctx) {
  requireAdmin(ctx);
  const e = findEvent(ctx.params.id);
  return {
    event: Object.assign(eventPublic(e), { checkinState: checkinState(e) }),
    rows: attendanceRows(e)
  };
}

function setAttendance(ctx) {
  requireAdmin(ctx);
  const e = findEvent(ctx.params.id);
  const { memberId, status, note } = ctx.body || {};
  const m = db().members.find((x) => x.id === memberId);
  if (!m) throw new HttpError(404, '干事不存在');
  const d = db();
  d.overrides = d.overrides.filter((o) => !(o.eventId === e.id && o.memberId === memberId));
  if (status && status !== 'auto') {
    d.overrides.push({
      id: store.uid('ov'),
      eventId: e.id,
      memberId,
      status,
      note: String(note || '').trim(),
      updatedAt: store.nowISO()
    });
  }
  store.save();
  return { ok: true, rows: attendanceRows(e) };
}

/* ---------------- 干事端统计 ---------------- */

function myData(ctx) {
  const s = requireMember(ctx);
  const d = db();
  const events = d.events.filter((e) => e.status !== 'draft');
  const records = events.map((e) => {
    const base = eventForMember(e, s.memberId);
    const rows = attendanceRows(e);
    const mine = rows.find((r) => r.memberId === s.memberId);
    return Object.assign(base, {
      attendanceStatus: mine ? mine.status : null,
      lateMinutes: mine ? mine.lateMinutes : 0
    });
  });
  const counted = records.filter((r) => r.attendanceStatus && r.attendanceStatus !== 'pending');
  const summary = {
    total: counted.length,
    present: counted.filter((r) => r.attendanceStatus === 'present').length,
    late: counted.filter((r) => r.attendanceStatus === 'late').length,
    leave: counted.filter((r) => r.attendanceStatus === 'leave').length,
    absent: counted.filter((r) => r.attendanceStatus === 'absent').length,
    signed: records.filter((r) => r.signupStatus === 'signed').length,
    withdrawn: records.filter((r) => r.signupStatus === 'withdrawn').length,
    checkins: records.filter((r) => r.checkedIn).length
  };
  summary.rate = summary.total ? Math.round(((summary.present + summary.late) / summary.total) * 100) : 0;
  return {
    records,
    summary,
    member: publicMember(d.members.find((m) => m.id === s.memberId)),
    centerName: d.settings.centerName,
    teams: d.settings.teams
  };
}

/* ---------------- 主任端总览 ---------------- */

function dashboard(ctx) {
  requireAdmin(ctx);
  const d = db();
  const month = new Date().toISOString().slice(0, 7);
  const activeMembers = d.members.filter((m) => m.active !== false && m.role === 'member');
  const events = d.events;
  const monthEvents = events.filter((e) => (e.date || '').startsWith(month));
  const checked = d.checkins.length;
  const signedTotal = d.signups.filter((s) => s.status === 'signed').length;
  const withdrawn = d.signups.filter((s) => s.status === 'withdrawn');
  const pendingLeaves = d.leaves.filter((l) => l.status === 'pending');
  const today = new Date().toISOString().slice(0, 10);
  const upcoming = events
    .filter((e) => e.date >= today)
    .sort((a, b) => (a.date + (a.startTime || '')).localeCompare(b.date + (b.startTime || '')))
    .slice(0, 5)
    .map((e) => ({
      id: e.id,
      title: e.title,
      type: e.type,
      date: e.date,
      startTime: e.startTime,
      location: e.location,
      signedCount: signupCount(e.id),
      checkinCount: d.checkins.filter((c) => c.eventId === e.id).length
    }));
  const teamStats = d.settings.teams.map((t) => {
    const members = activeMembers.filter((m) => m.team === t);
    let present = 0;
    let late = 0;
    let leave = 0;
    let absent = 0;
    events.forEach((e) => {
      const rows = attendanceRows(e).filter((r) => r.team === t);
      rows.forEach((r) => {
        if (r.status === 'present') present += 1;
        else if (r.status === 'late') late += 1;
        else if (r.status === 'leave') leave += 1;
        else if (r.status === 'absent') absent += 1;
      });
    });
    return { team: t, members: members.length, present, late, leave, absent };
  });
  const monthLeaves = d.leaves.filter((l) => (l.appliedAt || '').startsWith(month)).length;
  return {
    stats: {
      members: activeMembers.length,
      teams: d.settings.teams.length,
      monthEvents: monthEvents.length,
      totalEvents: events.length,
      signups: signedTotal,
      checkins: checked,
      withdrawn: withdrawn.length,
      pendingLeaves: pendingLeaves.length,
      monthLeaves
    },
    upcoming,
    pendingLeaves: pendingLeaves.slice(0, 5).map((l) => {
      const e = d.events.find((x) => x.id === l.eventId);
      return Object.assign({}, l, { eventTitle: e ? e.title : '' });
    }),
    teamStats,
    recentWithdraws: withdrawn
      .sort((a, b) => (a.withdrawnAt < b.withdrawnAt ? 1 : -1))
      .slice(0, 5)
      .map((w) => {
        const e = d.events.find((x) => x.id === w.eventId);
        return {
          name: w.memberName,
          team: w.team,
          eventTitle: e ? e.title : '',
          at: w.withdrawnAt,
          reason: w.withdrawReason
        };
      })
  };
}

/* ---------------- 导出 ---------------- */

function exportAttendance(ctx) {
  requireAdmin(ctx);
  const e = findEvent(ctx.params.id);
  const rows = attendanceRows(e);
  const label = { present: '出勤', late: '迟到', leave: '请假', absent: '缺勤', pending: '待签到' };
  const lines = ['姓名,团队,状态,签到时间,迟到分钟,请假事由'];
  rows.forEach((r) => {
    lines.push(
      [
        r.name,
        r.team,
        label[r.status] || r.status,
        r.checkinAt ? new Date(r.checkinAt).toLocaleString('zh-CN') : '',
        r.lateMinutes || '',
        r.leaveReason || ''
      ]
        .map((v) => '"' + String(v).replace(/"/g, '""') + '"')
        .join(',')
    );
  });
  return { filename: e.title + '-考勤.csv', csv: '\ufeff' + lines.join('\n') };
}

module.exports = {
  HttpError,
  getSession,
  lanAddress,
  login,
  logout,
  me,
  updateProfile,
  changePassword,
  getSettings,
  saveSettings,
  listMembers,
  publicMembers,
  createMember,
  updateMember,
  resetPasscode,
  importMembers,
  parseRoster,
  importRoster,
  clearRoster,
  listEvents,
  createEvent,
  updateEvent,
  deleteEvent,
  getEvent,
  eventQr,
  signup,
  withdraw,
  applyLeave,
  reviewLeave,
  listLeaves,
  checkinInfo,
  checkinSubmit,
  listCheckins,
  deleteCheckin,
  attendanceList,
  attendanceDetail,
  setAttendance,
  myData,
  dashboard,
  exportAttendance
};
