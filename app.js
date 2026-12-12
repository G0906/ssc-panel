'use strict';

/* ================= 基础工具 ================= */

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const contentEl = () => $('#content');

const esc = (s) =>
  String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

const ICON = {
  dash: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/></svg>',
  cal: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 11h18"/></svg>',
  qr: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M14 14h3v3h-3zM20 14v3M14 20h3M20 20h1"/></svg>',
  users: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-5.4 6-5.4s6 2.1 6 5.4"/><path d="M16 5.2A3.2 3.2 0 0 1 16 11"/><path d="M18 14.6c2 .7 3 2.5 3 5.4"/></svg>',
  clipboard: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="4" width="14" height="17" rx="3"/><path d="M9 4V3h6v1M9 10h6M9 14h4"/></svg>',
  gear: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2 2 2 0 1 1-4 0 1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3 15a2 2 0 1 1 0-4 1.7 1.7 0 0 0 1.5-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 10.2 4a2 2 0 1 1 4 0 1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1A1.7 1.7 0 0 0 21 11a2 2 0 1 1 0 4z"/></svg>',
  check: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
  clock: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  user: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="3.6"/><path d="M4.5 20c0-3.6 3.4-5.8 7.5-5.8s7.5 2.2 7.5 5.8"/></svg>',
  logout: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;margin-right:5px"><path d="M9 21H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3"/><path d="M16 17l5-5-5-5M21 12H9"/></svg>'
};

const STATE = {
  view: '',
  filterType: 'all',
  detail: null,
  teams: [],
  pendingLeaves: 0,
  me: null,
  formRoster: []
};

async function api(path, method, body) {
  const res = await fetch(path, {
    method: method || 'GET',
    credentials: 'same-origin',
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined
  });
  let data = {};
  try { data = await res.json(); } catch (e) { data = {}; }
  if (res.status === 401) {
    location.href = '/login';
    throw new Error('登录已过期');
  }
  if (!res.ok) throw new Error(data.error || '操作失败');
  return data;
}

let toastTimer;
function toast(msg, isErr) {
  const el = $('#toast');
  el.textContent = msg;
  el.className = 'toast show' + (isErr ? ' err' : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = 'toast'; }, 2800);
}

/* ================= 时间与状态 ================= */

const WEEK = ['日', '一', '二', '三', '四', '五', '六'];

function fmtDate(dateStr) {
  if (!dateStr) return '待定';
  const p = dateStr.split('-');
  const d = new Date(dateStr + 'T00:00:00');
  return p[1] + '月' + p[2] + '日 周' + WEEK[d.getDay()];
}

function fmtTimeRange(e) {
  if (!e.startTime) return '';
  return e.startTime + (e.endTime ? '–' + e.endTime : '');
}

function fmtStamp(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  const p = (n) => String(n).padStart(2, '0');
  return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
}

const ATT = {
  present: { label: '出勤', cls: 'ok' },
  late: { label: '迟到', cls: 'warn' },
  leave: { label: '请假', cls: 'info' },
  absent: { label: '缺勤', cls: 'danger' },
  pending: { label: '待签到', cls: 'line' }
};

function attBadge(status, extra) {
  const s = ATT[status] || ATT.pending;
  return '<span class="badge ' + s.cls + '"><i class="pt"></i>' + s.label + (extra || '') + '</span>';
}

function typeBadge(t) {
  return t === 'meeting'
    ? '<span class="badge info">会议</span>'
    : '<span class="badge brand">活动</span>';
}

function leaveBadge(status) {
  if (status === 'approved') return '<span class="badge ok">请假已通过</span>';
  if (status === 'pending') return '<span class="badge warn">请假审核中</span>';
  if (status === 'rejected') return '<span class="badge danger">请假被驳回</span>';
  return '';
}

function statCard(label, value, tag, cls, icon) {
  return '<div class="card stat ' + (cls || '') + '">' +
    '<div class="ic">' + (icon || '') + '</div>' +
    '<div class="k">' + label + '</div>' +
    '<div class="v">' + value + '</div>' +
    '<div class="tag">' + (tag || '') + '</div>' +
    '</div>';
}

function emptyBox(text, icon) {
  return '<div class="empty"><div class="big">' + (icon || '◌') + '</div>' + text + '</div>';
}

/* ================= 弹窗 ================= */

function openModal(inner, wide) {
  $('#modalRoot').innerHTML =
    '<div class="mask" id="mask"><div class="modal ' + (wide ? 'wide' : '') + '">' + inner + '</div></div>';
  document.body.style.overflow = 'hidden';
}

function closeModal() {
  $('#modalRoot').innerHTML = '';
  document.body.style.overflow = '';
}

function modalShell(title, body, footer, wide) {
  openModal(
    '<div class="modal-head"><h3>' + title + '</h3>' +
      '<button class="x" data-act="closeModal">✕</button></div>' +
      '<div class="modal-body">' + body + '</div>' +
      (footer ? '<div class="modal-foot">' + footer + '</div>' : ''),
    wide
  );
}

/* ================= 布局 ================= */

const NAV_ADMIN = [
  { key: 'dashboard', label: '工作总览', icon: 'dash' },
  { key: 'events', label: '活动与签到', icon: 'cal' },
  { key: 'attendance', label: '考勤管理', icon: 'clipboard' },
  { key: 'leaves', label: '请假审批', icon: 'clock', badge: 'pendingLeaves' },
  { key: 'accounts', label: '账号管理', icon: 'users' },
  { key: 'settings', label: '系统设置', icon: 'gear' }
];

const NAV_MEMBER = [
  { key: 'home', label: '我的面板', icon: 'dash' },
  { key: 'myEvents', label: '活动报名', icon: 'cal' },
  { key: 'myRecords', label: '我的记录', icon: 'clipboard' },
  { key: 'myAttendance', label: '我的考勤', icon: 'clock' }
];

const TITLES = {
  dashboard: '工作总览',
  events: '活动与签到管理',
  attendance: '考勤管理',
  leaves: '请假审批',
  accounts: '账号管理',
  settings: '系统设置',
  home: '我的面板',
  myEvents: '活动报名',
  myRecords: '我的参与记录',
  myAttendance: '我的考勤'
};

const ROLE_TEXT = { owner: '最高权限', admin: '二级管理', member: '干事' };

function renderNav() {
  const nav = STATE.me.isAdmin ? NAV_ADMIN : NAV_MEMBER;
  $('#nav').innerHTML = nav.map((n) => {
    const badge = n.badge && STATE[n.badge] ? '<span class="dot">' + STATE[n.badge] + '</span>' : '';
    return '<button class="nav-item ' + (STATE.view === n.key ? 'active' : '') + '" data-act="nav" data-view="' + n.key + '">' +
      (ICON[n.icon] || '') + '<span>' + n.label + '</span>' + badge + '</button>';
  }).join('');

  const a = STATE.me.account;
  const sub = STATE.me.isAdmin ? (ROLE_TEXT[a.role] || '管理员') : (a.team + ' · 干事');
  $('#sideFoot').innerHTML =
    '<div class="who"><div class="avatar">' + esc(a.name.slice(0, 1)) + '</div>' +
    '<div><div class="who-name">' + esc(a.name) + '</div><div class="who-role">' + esc(sub) + '</div></div></div>' +
    '<button class="logout" style="display:block;width:100%;text-align:left" data-act="openAccount">' + ICON.user + '账号设置 / 改密码</button>' +
    '<button class="logout" data-act="logout">' + ICON.logout + '退出登录</button>';

  $('#brandName').textContent = STATE.me.centerName || '赛事服务中心（二处）';
  $('#pageTitle').textContent = TITLES[STATE.view] || '';
  document.title = (TITLES[STATE.view] || '面板') + ' · ' + (STATE.me.centerName || '赛事服务中心（二处）');
}

function renderTopRight() {
  const today = new Date();
  const txt = today.getFullYear() + '年' + (today.getMonth() + 1) + '月' + today.getDate() + '日 周' + WEEK[today.getDay()];
  const extra = STATE.me.isAdmin
    ? '<button class="btn btn-ghost btn-sm" data-act="goSettings">系统设置</button>'
    : '';
  $('#topRight').innerHTML = '<span style="font-size:12.5px;color:#8893a7">' + txt + '</span>' + extra;
}

async function go(view) {
  STATE.view = view;
  renderNav();
  renderTopRight();
  contentEl().innerHTML = '<div class="skeleton" style="height:110px;margin-bottom:16px"></div><div class="skeleton" style="height:260px"></div>';
  try {
    const fn = VIEWS[view];
    if (!fn) throw new Error('页面不存在');
    await fn();
  } catch (err) {
    contentEl().innerHTML = '<div class="card"><div class="empty">' + esc(err.message) + '</div></div>';
  }
}

/* ================= 主任端：总览 ================= */

async function renderDashboard() {
  const d = await api('/api/dashboard');
  STATE.pendingLeaves = d.stats.pendingLeaves;
  renderNav();
  const s = d.stats;

  const upcoming = d.upcoming.length
    ? '<div class="list">' + d.upcoming.map((e) =>
        '<div class="list-row"><div>' +
          '<div class="ttl">' + typeBadge(e.type) + ' ' + esc(e.title) + '</div>' +
          '<div class="sb">' + fmtDate(e.date) + ' ' + esc(fmtTimeRange(e)) + (e.location ? ' · ' + esc(e.location) : '') + '</div>' +
        '</div><div class="right">' +
          '<span class="badge line">报名 ' + e.signedCount + '</span> ' +
          '<span class="badge line">签到 ' + e.checkinCount + '</span>' +
        '</div></div>'
      ).join('') + '</div>'
    : emptyBox('近期暂无活动安排，去「活动与签到」新建一场吧');

  const pending = d.pendingLeaves.length
    ? '<div class="list">' + d.pendingLeaves.map((l) =>
        '<div class="list-row"><div>' +
          '<div class="ttl">' + esc(l.name) + ' <span class="badge line">' + esc(l.team) + '</span></div>' +
          '<div class="sb">' + esc(l.eventTitle) + ' · ' + esc(l.reason) + '</div>' +
        '</div><div class="right">' +
          '<button class="btn btn-ok btn-sm" data-act="reviewLeave" data-id="' + l.id + '" data-status="approved">通过</button> ' +
          '<button class="btn btn-danger btn-sm" data-act="reviewLeave" data-id="' + l.id + '" data-status="rejected">驳回</button>' +
        '</div></div>'
      ).join('') + '</div>'
    : emptyBox('暂无待审批的请假申请', '✓');

  const teamRows = d.teamStats.map((t) => {
    const total = t.present + t.late + t.leave + t.absent;
    const w = (n) => (total ? (n / total) * 100 : 0);
    return '<div style="margin-bottom:14px">' +
      '<div style="display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:6px">' +
        '<span class="strong">' + esc(t.team) + ' <span style="color:#8893a7;font-weight:400">' + t.members + ' 人</span></span>' +
        '<span style="color:#8893a7">出勤 ' + t.present + ' · 迟到 ' + t.late + ' · 请假 ' + t.leave + ' · 缺勤 ' + t.absent + '</span>' +
      '</div>' +
      '<div class="bar">' +
        '<i class="p" style="width:' + w(t.present) + '%"></i>' +
        '<i class="l" style="width:' + w(t.late) + '%"></i>' +
        '<i class="v" style="width:' + w(t.leave) + '%"></i>' +
        '<i class="a" style="width:' + w(t.absent) + '%"></i>' +
      '</div></div>';
  }).join('') || emptyBox('暂无团队数据');

  const withdraws = d.recentWithdraws.length
    ? '<div class="list">' + d.recentWithdraws.map((w) =>
        '<div class="list-row"><div>' +
          '<div class="ttl">' + esc(w.name) + ' <span class="badge line">' + esc(w.team) + '</span></div>' +
          '<div class="sb">退出「' + esc(w.eventTitle) + '」' + (w.reason ? ' · ' + esc(w.reason) : '') + '</div>' +
        '</div><div class="right"><span class="badge warn">已退出</span><div class="sb">' + fmtStamp(w.at) + '</div></div></div>'
      ).join('') + '</div>'
    : emptyBox('暂无退出报名记录');

  contentEl().innerHTML =
    '<div class="grid grid-4" style="margin-bottom:16px">' +
      statCard('在册干事', s.members + '<small>人</small>', '共 ' + s.teams + ' 个团队', '', ICON.users) +
      statCard('本月活动', s.monthEvents + '<small>场</small>', '累计 ' + s.totalEvents + ' 场', 'info', ICON.cal) +
      statCard('累计报名', s.signups + '<small>人次</small>', '临时退出 ' + s.withdrawn + ' 人次', 'ok', ICON.check) +
      statCard('累计签到', s.checkins + '<small>人次</small>', '待审请假 ' + s.pendingLeaves + ' 条', 'warn', ICON.qr) +
    '</div>' +
    '<div class="grid grid-side" style="margin-bottom:16px">' +
      '<div class="card"><div class="card-head"><h3>近期活动安排</h3>' +
        '<span class="more" data-act="nav" data-view="events" style="cursor:pointer">查看全部 ›</span></div>' +
        '<div class="card-body" style="padding-top:4px">' + upcoming + '</div></div>' +
      '<div class="card"><div class="card-head"><h3>待审批请假</h3>' +
        '<span class="more" data-act="nav" data-view="leaves" style="cursor:pointer">全部 ›</span></div>' +
        '<div class="card-body" style="padding-top:4px">' + pending + '</div></div>' +
    '</div>' +
    '<div class="grid grid-side">' +
      '<div class="card"><div class="card-head"><h3>各团队考勤分布</h3>' +
        '<div class="legend" style="margin-left:auto">' +
          '<span><i style="background:#12b981"></i>出勤</span><span><i style="background:#f59e0b"></i>迟到</span>' +
          '<span><i style="background:#38bdf8"></i>请假</span><span><i style="background:#ef4444"></i>缺勤</span></div></div>' +
        '<div class="card-body">' + teamRows + '</div></div>' +
      '<div class="card"><div class="card-head"><h3>最近退出报名</h3><span class="more">临时退出自动留档</span></div>' +
        '<div class="card-body" style="padding-top:4px">' + withdraws + '</div></div>' +
    '</div>';
}

/* ================= 主任端：活动与签到 ================= */

function sortEvents(list) {
  const today = new Date().toISOString().slice(0, 10);
  const future = list.filter((e) => (e.date || '') >= today).sort((a, b) => (a.date + (a.startTime || '')).localeCompare(b.date + (b.startTime || '')));
  const past = list.filter((e) => (e.date || '') < today).sort((a, b) => (b.date + (b.startTime || '')).localeCompare(a.date + (a.startTime || '')));
  return future.concat(past);
}

async function renderEventsAdmin() {
  const data = await api('/api/events');
  let list = sortEvents(data.events);
  if (STATE.filterType !== 'all') list = list.filter((e) => e.type === STATE.filterType);

  const cards = list.map((e) => {
    const closed = e.status !== 'open';
    return '<div class="card event-card">' +
      '<div class="top"><div style="flex:1">' +
        '<h3>' + esc(e.title) + '</h3>' +
        '<div style="margin-top:7px;display:flex;gap:6px;flex-wrap:wrap">' + typeBadge(e.type) +
          (closed ? '<span class="badge line">报名已关闭</span>' : '<span class="badge ok">报名中</span>') +
          (e.allowWithdraw === false ? '<span class="badge warn">报名后不可退出</span>' : '<span class="badge line">允许退出</span>') +
          (e.checkinState && e.checkinState.open ? '<span class="badge brand">签到进行中</span>' : '<span class="badge line">签到未开放</span>') +
          (e.leavePending ? '<span class="badge warn">待审请假 ' + e.leavePending + '</span>' : '') +
        '</div>' +
      '</div></div>' +
      '<div class="meta">' +
        '<span>🗓 ' + fmtDate(e.date) + ' ' + esc(fmtTimeRange(e)) + '</span>' +
        (e.location ? '<span>📍 ' + esc(e.location) + '</span>' : '') +
        (e.signupDeadline ? '<span>报名截止 ' + esc(e.signupDeadline.replace('T', ' ')) + '</span>' : '') +
      '</div>' +
      '<div class="stats">' +
        '<div><b>' + e.signedCount + '</b>已报名</div>' +
        '<div><b>' + e.checkinCount + '</b>已签到</div>' +
        '<div><b>' + (e.capacity ? e.capacity : '不限') + '</b>名额</div>' +
        '<div><b>' + (e.type === 'meeting' ? '会议' : '活动') + '</b>类型</div>' +
      '</div>' +
      '<div class="acts">' +
        '<button class="btn btn-primary btn-sm" data-act="eventDetail" data-id="' + e.id + '">查看详情</button>' +
        '<button class="btn btn-ghost btn-sm" data-act="showQr" data-id="' + e.id + '">签到二维码</button>' +
        '<button class="btn btn-ghost btn-sm" data-act="editEvent" data-id="' + e.id + '">编辑</button>' +
        '<button class="btn btn-danger btn-sm" style="margin-left:auto" data-act="delEvent" data-id="' + e.id + '">删除</button>' +
      '</div></div>';
  }).join('');

  contentEl().innerHTML =
    '<div class="toolbar">' +
      '<div class="chips">' +
        ['all', 'activity', 'meeting'].map((t) =>
          '<span class="chip ' + (STATE.filterType === t ? 'on' : '') + '" data-act="filterType" data-t="' + t + '">' +
            (t === 'all' ? '全部' : t === 'activity' ? '活动' : '会议') + '</span>'
        ).join('') +
      '</div>' +
      '<div class="spacer"></div>' +
      '<button class="btn btn-primary" data-act="newEvent">＋ 新建活动 / 会议</button>' +
    '</div>' +
    (list.length ? '<div class="grid grid-2">' + cards + '</div>' : '<div class="card">' + emptyBox('还没有活动，点击右上角「新建活动 / 会议」开始') + '</div>');
}

/* ---------- 活动详情弹窗 ---------- */

function detailTabHtml(tab) {
  const d = STATE.detail.data;
  if (tab === 'signups') {
    if (!d.signups.length) return emptyBox('暂无报名记录');
    const rows = d.signups.slice().reverse().map((s) =>
      '<tr><td class="strong">' + esc(s.memberName) + '</td><td>' + esc(s.team) + '</td>' +
      '<td>' + (s.status === 'signed' ? '<span class="badge ok">已报名</span>' : '<span class="badge warn">已退出</span>') + '</td>' +
      '<td>' + fmtStamp(s.signedAt) + '</td>' +
      '<td>' + (s.status === 'withdrawn' ? fmtStamp(s.withdrawnAt) + (s.withdrawReason ? '<div class="sb">' + esc(s.withdrawReason) + '</div>' : '') : '—') + '</td></tr>'
    ).join('');
    return '<div class="table-wrap"><table><thead><tr><th>姓名</th><th>团队</th><th>状态</th><th>报名时间</th><th>退出时间 / 原因</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
  }
  if (tab === 'checkins') {
    if (!d.checkins.length) return emptyBox('暂无签到记录，分享二维码让干事扫码签到');
    const rows = d.checkins.map((c) =>
      '<tr><td class="strong">' + esc(c.name) + '</td><td>' + esc(c.team) + '</td>' +
      '<td>' + fmtStamp(c.at) + '</td>' +
      '<td>' + (c.late ? '<span class="badge warn">迟到 ' + c.lateMinutes + ' 分钟</span>' : '<span class="badge ok">按时签到</span>') + '</td>' +
      '<td>' + (c.memberId ? '<span class="badge line">已匹配干事</span>' : '<span class="badge line">外部人员</span>') + '</td>' +
      '<td><button class="btn btn-danger btn-sm" data-act="delCheckin" data-id="' + d.event.id + '" data-cid="' + c.id + '">删除</button></td></tr>'
    ).join('');
    return '<div class="table-wrap"><table><thead><tr><th>姓名</th><th>团队</th><th>签到时间</th><th>是否迟到</th><th>身份</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>';
  }
  if (tab === 'leaves') {
    if (!d.leaves.length) return emptyBox('暂无请假申请');
    const rows = d.leaves.slice().reverse().map((l) =>
      '<tr><td class="strong">' + esc(l.name) + '</td><td>' + esc(l.team) + '</td><td>' + esc(l.reason) + '</td>' +
      '<td>' + fmtStamp(l.appliedAt) + '</td>' +
      '<td>' + (l.status === 'approved' ? '<span class="badge ok">已通过</span>' : l.status === 'rejected' ? '<span class="badge danger">已驳回</span>' : '<span class="badge warn">待审核</span>') + '</td>' +
      '<td>' + (l.status === 'pending'
        ? '<button class="btn btn-ok btn-sm" data-act="reviewLeave" data-id="' + l.id + '" data-status="approved" data-event="' + d.event.id + '">通过</button> ' +
          '<button class="btn btn-danger btn-sm" data-act="reviewLeave" data-id="' + l.id + '" data-status="rejected" data-event="' + d.event.id + '">驳回</button>'
        : '—') + '</td></tr>'
    ).join('');
    return '<div class="table-wrap"><table><thead><tr><th>姓名</th><th>团队</th><th>请假事由</th><th>申请时间</th><th>状态</th><th>操作</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
  }
  if (tab === 'roster') {
    const roster = d.event.roster || [];
    const rTeams = [];
    roster.forEach((r) => { if (r.team && !rTeams.includes(r.team)) rTeams.push(r.team); });
    const head = '<div class="toolbar" style="margin-bottom:12px">' +
      '<span style="font-size:12.5px;color:#8893a7">名单可来自外部单位 / 项目团队（团队名不必在系统团队内）；导入后扫码签到端先选团队再填姓名，名单外人员无法签到</span>' +
      '<div class="spacer"></div>' +
      '<button class="btn btn-ghost btn-sm" data-act="pickImport" data-kind="roster" data-id="' + d.event.id + '">📥 导入 Excel 名单</button>' +
      (roster.length ? '<button class="btn btn-danger btn-sm" data-act="clearRoster" data-id="' + d.event.id + '">清空名单</button>' : '') +
      '</div>' +
      (roster.length
        ? '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">' +
            '<span class="badge line">名单 ' + roster.length + ' 人</span>' +
            rTeams.map((t) => '<span class="badge ' + ((STATE.teams || []).includes(t) ? 'line' : 'brand') + '">' + esc(t) + ((STATE.teams || []).includes(t) ? '' : ' · 外部') + '</span>').join('') +
          '</div>'
        : '');
    if (!roster.length) {
      return head + emptyBox('尚未导入签到名单，当前为自由签到（自行选团队 + 填姓名）');
    }
    const rows = roster.map((r) => {
      const hit = d.checkins.find((c) => c.name === r.name && (!r.team || c.team === r.team));
      return '<tr><td class="strong">' + esc(r.name) + '</td><td>' + esc(r.team || '—') + '</td>' +
        '<td>' + (hit ? '<span class="badge ok">已签到</span>' : '<span class="badge line">未签到</span>') + '</td>' +
        '<td>' + (hit ? fmtStamp(hit.at) : '—') + '</td></tr>';
    }).join('');
    return head + '<div class="table-wrap"><table><thead><tr><th>姓名</th><th>团队</th><th>签到状态</th><th>签到时间</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
  }
  // 考勤
  const rows = d.attendance.map((r) =>
    '<tr><td class="strong">' + esc(r.name) + '</td><td>' + esc(r.team) + '</td>' +
    '<td>' + attBadge(r.status) + (r.source === 'manual' ? ' <span class="badge line">手动</span>' : '') + '</td>' +
    '<td>' + (r.checkinAt ? fmtStamp(r.checkinAt) : '—') + '</td>' +
    '<td>' + (r.lateMinutes ? r.lateMinutes + ' 分钟' : '—') + '</td>' +
    '<td>' + (r.leaveReason ? esc(r.leaveReason) : '—') + '</td>' +
    '<td><select class="select" style="padding:6px 28px 6px 10px;font-size:12px;width:104px" data-change="setAtt" data-id="' + d.event.id + '" data-m="' + r.memberId + '">' +
      [['auto', '自动判定'], ['present', '出勤'], ['late', '迟到'], ['leave', '请假'], ['absent', '缺勤']]
        .map((o) => '<option value="' + o[0] + '"' + (r.source === 'manual' && o[0] === r.status ? ' selected' : (r.source !== 'manual' && o[0] === 'auto' ? ' selected' : '')) + '>' + o[1] + '</option>').join('') +
    '</select></td></tr>'
  ).join('');
  return '<div class="toolbar" style="margin-bottom:12px">' +
      '<span class="badge ok">出勤 ' + d.summary.present + '</span>' +
      '<span class="badge warn">迟到 ' + d.summary.late + '</span>' +
      '<span class="badge info">请假 ' + d.summary.leave + '</span>' +
      '<span class="badge danger">缺勤 ' + d.summary.absent + '</span>' +
      '<span class="badge line">待签到 ' + d.summary.pending + '</span>' +
      '<div class="spacer"></div>' +
      '<a class="btn btn-ghost btn-sm" href="/api/events/' + d.event.id + '/export">导出考勤表</a>' +
    '</div>' +
    '<div class="table-wrap"><table><thead><tr><th>姓名</th><th>团队</th><th>状态</th><th>签到时间</th><th>迟到</th><th>请假事由</th><th>手动调整</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
}

function renderDetailModal() {
  const d = STATE.detail.data;
  const tab = STATE.detail.tab;
  const tabs = [['signups', '报名名单 (' + d.signups.length + ')'], ['roster', '签到名单 (' + ((d.event.roster || []).length) + ')'], ['checkins', '签到记录 (' + d.checkins.length + ')'], ['leaves', '请假 (' + d.leaves.length + ')'], ['attendance', '考勤总览']];
  const body =
    '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:14px">' +
      typeBadge(d.event.type) +
      '<span class="badge line">' + fmtDate(d.event.date) + ' ' + esc(fmtTimeRange(d.event)) + '</span>' +
      (d.event.location ? '<span class="badge line">' + esc(d.event.location) + '</span>' : '') +
      '<span class="badge ' + (d.event.checkinState.open ? 'brand' : 'line') + '">' + esc(d.event.checkinState.reason) + '</span>' +
      '<div style="margin-left:auto"><button class="btn btn-ghost btn-sm" data-act="showQr" data-id="' + d.event.id + '">签到二维码</button></div>' +
    '</div>' +
    '<div class="tabs">' + tabs.map((t) =>
      '<button class="' + (tab === t[0] ? 'active' : '') + '" data-act="detailTab" data-tab="' + t[0] + '">' + t[1] + '</button>'
    ).join('') + '</div>' +
    detailTabHtml(tab);
  modalShell(esc(d.event.title) + ' · 管理', body, '<button class="btn btn-ghost" data-act="closeModal">关闭</button>', true);
}

async function openEventDetail(id, tab) {
  const d = await api('/api/events/' + id);
  STATE.detail = { data: d, tab: tab || 'signups' };
  renderDetailModal();
}

/* ---------- 新建 / 编辑活动 ---------- */

function rosterBoxHtml() {
  const roster = STATE.formRoster || [];
  const sysTeams = STATE.teams || [];
  const rTeams = [];
  roster.forEach((r) => { if (r.team && !rTeams.includes(r.team)) rTeams.push(r.team); });
  return '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">' +
      '<button type="button" class="btn btn-ghost btn-sm" data-act="formImportRoster">📥 导入 Excel 名单</button>' +
      (roster.length ? '<button type="button" class="btn btn-danger btn-sm" data-act="formClearRoster">清空名单</button>' : '') +
      '<span class="badge ' + (roster.length ? 'ok' : 'line') + '">' + (roster.length ? '已载入 ' + roster.length + ' 人' : '未导入，签到自由填写') + '</span>' +
    '</div>' +
    (rTeams.length
      ? '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px">' +
          rTeams.map((t) => '<span class="badge ' + (sysTeams.includes(t) ? 'line' : 'brand') + '">' + esc(t) + (sysTeams.includes(t) ? '' : ' · 外部') + '</span>').join('') +
        '</div>'
      : '') +
    '<div class="hint" style="margin-top:10px">Excel 前两列为「姓名」「团队」，团队可填外部单位 / 项目团队。导入后扫码签到端先选团队再填姓名，名单外人员无法签到。</div>';
}

async function openEventForm(id) {
  let e = { title: '', type: 'activity', date: new Date().toISOString().slice(0, 10), startTime: '14:00', endTime: '17:00', location: '', description: '', capacity: 0, signupDeadline: '', status: 'open', checkin: { enabled: true, scope: 'all', teams: [], oneTime: true, lateGraceMinutes: 10, beforeMinutes: 30, afterMinutes: 60, forceOpen: false } };
  if (id) {
    const d = await api('/api/events/' + id);
    e = Object.assign(e, d.event);
    e.checkin = Object.assign({ enabled: true, scope: 'all', teams: [], oneTime: true, lateGraceMinutes: 10, beforeMinutes: 30, afterMinutes: 60, forceOpen: false }, d.event.checkin || {});
  }
  const teams = STATE.teams || [];
  STATE.formRoster = (e.roster || []).map((r) => ({ name: r.name, team: r.team || '' }));
  const body =
    '<div class="row-2">' +
      '<div class="field"><label>名称</label><input class="input" id="fTitle" value="' + esc(e.title) + '" placeholder="如：校园马拉松志愿服务" /></div>' +
      '<div class="field"><label>类型</label><select class="select" id="fType">' +
        '<option value="activity"' + (e.type === 'activity' ? ' selected' : '') + '>活动</option>' +
        '<option value="meeting"' + (e.type === 'meeting' ? ' selected' : '') + '>会议（考勤）</option></select></div>' +
    '</div>' +
    '<div class="row-2">' +
      '<div class="field"><label>日期</label><input class="input" type="date" id="fDate" value="' + esc(e.date) + '" /></div>' +
      '<div class="field"><label>地点</label><input class="input" id="fLocation" value="' + esc(e.location) + '" placeholder="如：体育馆 3 号门" /></div>' +
    '</div>' +
    '<div class="row-2">' +
      '<div class="field"><label>开始时间</label><input class="input" type="time" id="fStart" value="' + esc(e.startTime) + '" /></div>' +
      '<div class="field"><label>结束时间</label><input class="input" type="time" id="fEnd" value="' + esc(e.endTime) + '" /></div>' +
    '</div>' +
    '<div class="row-2">' +
      '<div class="field"><label>报名人数上限（0 为不限）</label><input class="input" type="number" min="0" id="fCap" value="' + (e.capacity || 0) + '" /></div>' +
      '<div class="field"><label>报名截止时间</label><input class="input" type="datetime-local" id="fDeadline" value="' + esc((e.signupDeadline || '').slice(0, 16)) + '" /></div>' +
    '</div>' +
    '<div class="field"><label>说明</label><textarea class="textarea" id="fDesc" placeholder="集合方式、注意事项等">' + esc(e.description) + '</textarea></div>' +
    '<div class="divider"></div>' +
    '<div class="section-title">报名设置</div>' +
    '<div class="field"><label class="switch"><input type="checkbox" id="fAllowWithdraw"' + (e.allowWithdraw !== false ? ' checked' : '') + ' /><span class="track"></span>允许干事自主退出报名</label>' +
      '<div class="hint">勾选：报名前提示「请再次确认个人时间安排」；不勾选：提示「活动一经报名不允许退出」。退出记录都会留档并标记影响后续报名。</div></div>' +
    '<div class="divider"></div>' +
    '<div class="section-title">签到设置</div>' +
    '<div class="field"><label class="switch"><input type="checkbox" id="fCkEnabled"' + (e.checkin.enabled ? ' checked' : '') + ' /><span class="track"></span>开启扫码签到（生成专属二维码）</label></div>' +
    '<div class="row-2">' +
      '<div class="field"><label>签到对象</label><select class="select" id="fScope">' +
        '<option value="all"' + (e.checkin.scope === 'all' ? ' selected' : '') + '>全体人员（不限团队）</option>' +
        '<option value="teams"' + (e.checkin.scope === 'teams' ? ' selected' : '') + '>指定团队</option>' +
        '<option value="signups"' + (e.checkin.scope === 'signups' ? ' selected' : '') + '>仅限已报名人员</option>' +
      '</select></div>' +
      '<div class="field"><label>迟到判定（分钟后）</label><input class="input" type="number" min="0" id="fGrace" value="' + (e.checkin.lateGraceMinutes ?? 10) + '" /></div>' +
    '</div>' +
    '<div class="field" id="teamPickWrap"><label>允许签到的团队</label><div class="chips" id="fTeams">' +
      teams.map((t) => '<span class="chip ' + (e.checkin.teams && e.checkin.teams.includes(t) ? 'on' : '') + '" data-act="toggleTeam" data-t="' + esc(t) + '">' + esc(t) + '</span>').join('') +
    '</div><div class="hint">仅在「指定团队」模式下生效；不选则默认全部团队。</div></div>' +
    '<div class="hint" style="margin:-4px 0 12px">签到对象也可直接导入外部单位 / 项目团队的 Excel 名单，见下方「签到名单」。</div>' +
    '<div class="row-2">' +
      '<div class="field"><label>签到提前开放（分钟）</label><input class="input" type="number" min="0" id="fBefore" value="' + (e.checkin.beforeMinutes ?? 30) + '" /></div>' +
      '<div class="field"><label>结束后可签到时延（分钟）</label><input class="input" type="number" min="0" id="fAfter" value="' + (e.checkin.afterMinutes ?? 60) + '" /></div>' +
    '</div>' +
    '<div class="field"><label class="switch"><input type="checkbox" id="fOneTime"' + (e.checkin.oneTime !== false ? ' checked' : '') + ' /><span class="track"></span>每人只能签到一次（同一姓名不可重复签到）</label></div>' +
    '<div class="field"><label class="switch"><input type="checkbox" id="fForce"' + (e.checkin.forceOpen ? ' checked' : '') + ' /><span class="track"></span>手动强制开启签到（忽略时间窗口）</label></div>' +
    '<div class="field"><label>签到名单（可选）</label><div id="fRosterBody">' + rosterBoxHtml() + '</div></div>';

  modalShell(
    id ? '编辑：' + esc(e.title) : '新建活动 / 会议',
    body,
    '<button class="btn btn-ghost" data-act="closeModal">取消</button>' +
    '<button class="btn btn-primary" data-act="saveEvent" data-id="' + (id || '') + '">保存</button>'
  );

  const scopeSync = () => {
    $('#teamPickWrap').style.display = $('#fScope').value === 'teams' ? '' : 'none';
  };
  $('#fScope').addEventListener('change', scopeSync);
  scopeSync();
}

async function saveEvent(id) {
  const checkin = {
    enabled: $('#fCkEnabled').checked,
    scope: $('#fScope').value,
    teams: $$('#fTeams .chip.on').map((c) => c.dataset.t),
    oneTime: $('#fOneTime').checked,
    lateGraceMinutes: Number($('#fGrace').value) || 0,
    beforeMinutes: Number($('#fBefore').value) || 0,
    afterMinutes: Number($('#fAfter').value) || 0,
    forceOpen: $('#fForce').checked
  };
  const payload = {
    title: $('#fTitle').value.trim(),
    type: $('#fType').value,
    date: $('#fDate').value,
    startTime: $('#fStart').value,
    endTime: $('#fEnd').value,
    location: $('#fLocation').value.trim(),
    description: $('#fDesc').value.trim(),
    capacity: Number($('#fCap').value) || 0,
    signupDeadline: $('#fDeadline').value,
    allowWithdraw: $('#fAllowWithdraw').checked,
    roster: STATE.formRoster || [],
    checkin
  };
  if (!payload.title) return toast('请填写名称', true);
  if (!payload.date) return toast('请选择日期', true);
  try {
    if (id) await api('/api/events/' + id, 'PUT', payload);
    else await api('/api/events', 'POST', payload);
    STATE.formRoster = [];
    closeModal();
    toast(id ? '已保存修改' : '创建成功，可分享签到二维码了');
    go('events');
  } catch (err) {
    toast(err.message, true);
  }
}

/* ---------- 二维码 ---------- */

async function showQr(id) {
  try {
    const d = await api('/api/events/' + id + '/qr');
    modalShell(
      '签到二维码',
      '<div class="qr-box">' +
        '<div class="qr-frame">' + d.svg + '</div>' +
        '<div style="flex:1;min-width:220px">' +
          '<div style="font-size:13.5px;color:#475469;line-height:1.9">' +
            '扫码后需选择<b>所属团队</b>并填写<b>姓名</b>完成签到。<br />' +
            '系统按姓名 + 团队判定，<b>每人仅可签到一次</b>。' +
          '</div>' +
          '<div class="field" style="margin-top:14px"><label>签到链接（手机需与电脑同一网络）</label>' +
            '<input class="input mono" id="qrLink" readonly value="' + esc(d.url) + '" /></div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
            '<button class="btn btn-ghost btn-sm" data-act="copyQr" >复制链接</button>' +
            '<button class="btn ' + (d.state.open ? 'btn-danger' : 'btn-primary') + ' btn-sm" data-act="forceCheckin" data-id="' + id + '" data-on="' + (d.state.open ? '0' : '1') + '">' +
              (d.state.open ? '立即结束签到' : '立即开启签到') + '</button>' +
          '</div>' +
          '<div class="hint">签到状态：' + esc(d.state.reason) + '</div>' +
        '</div>' +
      '</div>' +
      '<div class="hint" style="margin-top:16px">' +
        '提示：若生成的链接是 localhost，请在「系统设置 → 扫码访问地址」中填写本机局域网 IP，例如 http://192.168.1.8:5173，手机扫码后才能打开。' +
      '</div>',
      '<button class="btn btn-ghost" data-act="closeModal">关闭</button>' +
      '<button class="btn btn-primary" data-act="printQr" data-id="' + id + '">打印 / 保存图片</button>',
      true
    );
  } catch (err) {
    toast(err.message, true);
  }
}

/* ================= 主任端：考勤管理 ================= */

async function renderAttendanceAdmin() {
  const d = await api('/api/attendance');
  const rows = d.events.map((e) => {
    const total = e.total || 0;
    const rate = total ? Math.round(((e.present + e.late) / total) * 100) : 0;
    return '<tr>' +
      '<td class="strong">' + typeBadge(e.type) + ' ' + esc(e.title) + '</td>' +
      '<td>' + fmtDate(e.date) + ' ' + esc(fmtTimeRange(e)) + '</td>' +
      '<td><span class="badge ok">' + e.present + '</span></td>' +
      '<td><span class="badge warn">' + e.late + '</span></td>' +
      '<td><span class="badge info">' + e.leave + '</span></td>' +
      '<td><span class="badge danger">' + e.absent + '</span></td>' +
      '<td><span class="badge line">' + e.pending + '</span></td>' +
      '<td style="min-width:120px"><div class="bar" style="height:6px"><i class="p" style="width:' + rate + '%"></i></div>' +
        '<div class="sb" style="font-size:11px;color:#8893a7;margin-top:4px">出勤率 ' + rate + '%</div></td>' +
      '<td><button class="btn btn-soft btn-sm" data-act="eventDetail" data-id="' + e.id + '" data-tab="attendance">考勤明细</button></td>' +
      '</tr>';
  }).join('');

  contentEl().innerHTML =
    '<div class="card">' +
      '<div class="card-head"><h3>全部活动 / 会议考勤汇总</h3>' +
        '<span class="more">签到成功自动计入出勤，超时记为迟到，已批准请假记为请假</span></div>' +
      '<div class="card-body" style="padding:6px 8px 16px">' +
        (d.events.length
          ? '<div class="table-wrap"><table><thead><tr><th>名称</th><th>时间</th><th>出勤</th><th>迟到</th><th>请假</th><th>缺勤</th><th>待签到</th><th>出勤率</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>'
          : emptyBox('暂无考勤数据')) +
      '</div></div>' +
    '<div class="card" style="margin-top:16px"><div class="card-body" style="display:flex;gap:12px;align-items:flex-start">' +
      '<div class="ic" style="width:34px;height:34px;border-radius:10px;background:#eaf0ff;color:#1d5cff;display:grid;place-items:center;flex:none">' + ICON.clipboard + '</div>' +
      '<div style="font-size:12.5px;color:#475469;line-height:1.9">' +
        '判定规则：扫码签到时间在「开始时间 + 迟到宽限」内记为<b>出勤</b>，超出记为<b>迟到</b>；已审批通过的请假记为<b>请假</b>；' +
        '活动结束后仍未签到记为<b>缺勤</b>。主任可在明细中手动调整任意干事的考勤状态，调整后不受自动判定影响。' +
      '</div></div></div>';
}

/* ================= 主任端：请假审批 ================= */

async function renderLeavesAdmin() {
  const d = await api('/api/leaves');
  STATE.pendingLeaves = d.leaves.filter((l) => l.status === 'pending').length;
  renderNav();
  const rows = d.leaves.map((l) =>
    '<tr><td class="strong">' + esc(l.name) + '</td><td>' + esc(l.team) + '</td>' +
    '<td>' + esc(l.eventTitle) + '<div class="sb" style="font-size:11px;color:#8893a7">' + esc(l.eventDate) + '</div></td>' +
    '<td>' + esc(l.reason) + '</td><td>' + fmtStamp(l.appliedAt) + '</td>' +
    '<td>' + (l.status === 'approved' ? '<span class="badge ok">已通过</span>' :
      l.status === 'rejected' ? '<span class="badge danger">已驳回</span>' : '<span class="badge warn">待审核</span>') + '</td>' +
    '<td>' + (l.status === 'pending'
      ? '<button class="btn btn-ok btn-sm" data-act="reviewLeave" data-id="' + l.id + '" data-status="approved">通过</button> ' +
        '<button class="btn btn-danger btn-sm" data-act="reviewLeave" data-id="' + l.id + '" data-status="rejected">驳回</button>'
      : (l.reviewedAt ? fmtStamp(l.reviewedAt) : '—')) + '</td></tr>'
  ).join('');

  contentEl().innerHTML =
    '<div class="card"><div class="card-head"><h3>请假申请</h3><span class="more">干事提交后在此审批，通过后考勤自动记为请假</span></div>' +
      '<div class="card-body" style="padding:6px 8px 16px">' +
        (d.leaves.length
          ? '<div class="table-wrap"><table><thead><tr><th>姓名</th><th>团队</th><th>活动 / 会议</th><th>事由</th><th>申请时间</th><th>状态</th><th>操作</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
          : emptyBox('暂无请假申请')) +
      '</div></div>';
}

/* ================= 主任端：干事管理 ================= */

async function renderAccountsAdmin() {
  const d = await api('/api/members');
  STATE.teams = d.teams;
  STATE.isOwner = d.isOwner;
  const tab = STATE.accountTab || 'member';
  const owners = d.members.filter((m) => m.role === 'owner' || m.role === 'admin');
  const members = d.members.filter((m) => m.role === 'member');

  const actionBtns = (m) =>
    '<button class="btn btn-ghost btn-sm" data-act="editMember" data-id="' + m.id + '">编辑</button> ' +
    '<button class="btn btn-ghost btn-sm" data-act="resetPwd" data-id="' + m.id + '">重置密码</button> ' +
    '<button class="btn ' + (m.active ? 'btn-danger' : 'btn-ok') + ' btn-sm" data-act="toggleMember" data-id="' + m.id + '" data-active="' + (m.active ? '0' : '1') + '">' + (m.active ? '停用' : '启用') + '</button>';

  const memberRows = members.map((m) =>
    '<tr><td class="strong">' + esc(m.name) + '</td><td>' + esc(m.team) + '</td>' +
    '<td class="mono">' + esc(m.passcode) + '</td>' +
    '<td>' + (m.active ? '<span class="badge ok">在用</span>' : '<span class="badge line">已停用</span>') + '</td>' +
    '<td style="white-space:nowrap">' + actionBtns(m) + '</td></tr>'
  ).join('');

  const adminRows = owners.map((m) =>
    '<tr><td class="strong">' + esc(m.name) + '</td>' +
    '<td>' + (m.role === 'owner' ? '<span class="badge brand">最高权限</span>' : '<span class="badge info">二级管理员</span>') + '</td>' +
    '<td class="mono">' + esc(m.passcode) + '</td>' +
    '<td>' + (m.active ? '<span class="badge ok">在用</span>' : '<span class="badge line">已停用</span>') + '</td>' +
    '<td style="white-space:nowrap">' + (d.isOwner || m.role !== 'owner' ? actionBtns(m) : '<span class="badge line">无权限</span>') + '</td></tr>'
  ).join('');

  const tabs =
    '<div class="tabs" style="margin-bottom:14px">' +
      '<button class="' + (tab === 'member' ? 'active' : '') + '" data-act="accountTab" data-tab="member">干事账号 (' + members.length + ')</button>' +
      '<button class="' + (tab === 'admin' ? 'active' : '') + '" data-act="accountTab" data-tab="admin">管理员账号 (' + owners.length + ')</button>' +
    '</div>';

  const toolbar = tab === 'member'
    ? '<div class="toolbar" style="margin-bottom:12px">' +
        '<span style="font-size:12.5px;color:#8893a7">干事用「姓名 + 密码」登录干事端</span><div class="spacer"></div>' +
        '<button class="btn btn-ghost btn-sm" data-act="pickImport" data-kind="members">📥 Excel 导入干事名单</button>' +
        '<button class="btn btn-primary btn-sm" data-act="newMember">＋ 新增干事</button>' +
      '</div>'
    : '<div class="toolbar" style="margin-bottom:12px">' +
        '<span style="font-size:12.5px;color:#8893a7">' +
          (d.isOwner ? '最高权限可添加管理员；二级管理员仅能查看' : '二级管理员不可添加或修改管理员账号') +
        '</span><div class="spacer"></div>' +
        (d.isOwner
          ? '<button class="btn btn-primary btn-sm" data-act="newAdmin">＋ 添加管理员</button>'
          : '<button class="btn btn-ghost btn-sm" disabled>无添加权限</button>') +
      '</div>';

  const table = tab === 'member'
    ? (members.length
        ? '<div class="table-wrap"><table><thead><tr><th>姓名</th><th>团队</th><th>登录密码</th><th>状态</th><th>操作</th></tr></thead><tbody>' + memberRows + '</tbody></table></div>'
        : emptyBox('还没有干事账号，可手动新增或用 Excel 一键导入'))
    : (owners.length
        ? '<div class="table-wrap"><table><thead><tr><th>账号名称</th><th>权限级别</th><th>登录密码</th><th>状态</th><th>操作</th></tr></thead><tbody>' + adminRows + '</tbody></table></div>'
        : emptyBox('暂无管理员账号'));

  contentEl().innerHTML =
    '<div class="card" style="margin-bottom:16px"><div class="card-body" style="padding:16px 18px 0">' + tabs + toolbar + '</div>' +
      '<div class="card-body" style="padding:0 8px 16px">' + table + '</div></div>' +
    '<div class="card"><div class="card-head"><h3>团队设置</h3><span class="more">用于报名、签到与考勤分组统计</span></div>' +
      '<div class="card-body"><div class="chips">' +
        d.teams.map((t) => '<span class="chip static on">' + esc(t) + '<span class="rm" data-act="delTeam" data-t="' + esc(t) + '">×</span></span>').join('') +
      '</div><div style="display:flex;gap:8px;margin-top:12px;max-width:360px">' +
        '<input class="input" id="newTeam" placeholder="输入新团队名称" />' +
        '<button class="btn btn-primary btn-sm" data-act="addTeam">添加</button>' +
      '</div>' +
      '<div class="hint" style="margin-top:12px">Excel 导入格式：第一列「姓名」，第二列「团队」，可选「身份」「密码」。' +
      '身份填“管理员/最高权限”即生成管理员账号，留空为干事。</div></div></div>';
}

function readFileBase64(file) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result));
    fr.onerror = () => reject(new Error('文件读取失败'));
    fr.readAsDataURL(file);
  });
}

function chooseFile() {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.xlsx,.xls,.csv';
    input.onchange = () => resolve((input.files && input.files[0]) || null);
    input.click();
  });
}

async function pickFile(kind, eventId) {
  const file = await chooseFile();
  if (!file) return;
  try {
    const file64 = await readFileBase64(file);
    if (kind === 'members') {
      const r = await api('/api/import/members', 'POST', { file: file64, filename: file.name });
      const skipTxt = r.skipped.length ? '，跳过 ' + r.skipped.length + ' 行（' + r.skipped.map((x) => x.name + '：' + x.reason).join('；') + '）' : '';
      toast('成功导入 ' + r.total + ' 个账号' + skipTxt, r.total === 0);
      go('accounts');
    } else {
      const r = await api('/api/events/' + eventId + '/roster', 'POST', { file: file64, filename: file.name });
      const extra = (r.teams || []).filter((t) => !(STATE.teams || []).includes(t));
      toast('签到名单已导入 ' + r.roster.length + ' 人' + (extra.length ? '，含外部团队：' + extra.join('、') : ''));
      await openEventDetail(eventId, 'roster');
    }
  } catch (err) {
    toast(err.message, true);
  }
}

async function importRosterToForm() {
  const file = await chooseFile();
  if (!file) return;
  try {
    const file64 = await readFileBase64(file);
    const r = await api('/api/import/roster', 'POST', { file: file64, filename: file.name });
    STATE.formRoster = r.roster || [];
    const box = document.getElementById('fRosterBody');
    if (box) box.innerHTML = rosterBoxHtml();
    const extra = (r.teams || []).filter((t) => !(STATE.teams || []).includes(t));
    toast('已载入 ' + STATE.formRoster.length + ' 人' + (extra.length ? '，含外部团队：' + extra.join('、') : '') + '，保存后生效');
  } catch (err) {
    toast(err.message, true);
  }
}

function openMemberForm(m, kind) {
  const teams = STATE.teams || [];
  const isNew = !m;
  const role = m ? m.role : (kind === 'admin' ? 'admin' : 'member');
  const isAdminAcct = role === 'owner' || role === 'admin';
  const body =
    '<div class="row-2">' +
      '<div class="field"><label>' + (isAdminAcct ? '账号名称' : '姓名') + '</label><input class="input" id="mName" value="' + esc(m ? m.name : '') + '" placeholder="' + (isAdminAcct ? '如：副主任 张老师' : '干事姓名') + '" /></div>' +
      '<div class="field" id="teamField" style="' + (isAdminAcct ? 'display:none' : '') + '"><label>所属团队</label><select class="select" id="mTeam">' +
        teams.map((t) => '<option value="' + esc(t) + '"' + (m && m.team === t ? ' selected' : '') + '>' + esc(t) + '</option>').join('') +
      '</select></div>' +
    '</div>' +
    (STATE.isOwner
      ? '<div class="row-2">' +
          '<div class="field"><label>账号类型</label><select class="select" id="mRole">' +
            '<option value="member"' + (role === 'member' ? ' selected' : '') + '>干事</option>' +
            '<option value="admin"' + (role === 'admin' ? ' selected' : '') + '>二级管理员</option>' +
            '<option value="owner"' + (role === 'owner' ? ' selected' : '') + '>最高权限管理员</option>' +
          '</select></div>' +
          '<div class="field"><label>登录密码</label><input class="input" id="mPwd" value="' + esc(m ? m.passcode : '') + '" placeholder="默认 1234" /></div>' +
        '</div>'
      : '<div class="field"><label>登录密码</label><input class="input" id="mPwd" value="' + esc(m && m.passcode !== '••••••' ? m.passcode : '') + '" placeholder="默认 1234" /></div>') +
    '<div class="hint">' + (isAdminAcct
      ? '管理员账号登录管理员端，可管理活动、考勤与干事账号；二级管理员不能添加管理员。'
      : '干事使用「姓名 + 密码」登录干事端，登录后可自行修改密码。') + '</div>';
  modalShell(
    isNew ? (isAdminAcct ? '添加管理员' : '新增干事') : '编辑账号',
    body,
    '<button class="btn btn-ghost" data-act="closeModal">取消</button>' +
    '<button class="btn btn-primary" data-act="saveMember" data-id="' + (m ? m.id : '') + '">保存</button>'
  );
  const roleSel = $('#mRole');
  if (roleSel) {
    const sync = () => {
      const adminAcct = roleSel.value !== 'member';
      $('#teamField').style.display = adminAcct ? 'none' : '';
    };
    roleSel.addEventListener('change', sync);
    sync();
  }
}

async function saveMember(id) {
  const roleEl = $('#mRole');
  const payload = {
    name: $('#mName').value.trim(),
    team: roleEl && roleEl.value !== 'member' ? '' : $('#mTeam').value,
    passcode: $('#mPwd').value.trim()
  };
  if (roleEl) payload.role = roleEl.value;
  if (!payload.name) return toast('请填写姓名', true);
  try {
    if (id) await api('/api/members/' + id, 'PUT', payload);
    else await api('/api/members', 'POST', payload);
    closeModal();
    toast('已保存');
    go('accounts');
  } catch (err) {
    toast(err.message, true);
  }
}

/* ================= 主任端：系统设置 ================= */

async function renderSettings() {
  const d = await api('/api/settings');
  const a = STATE.me.account;
  contentEl().innerHTML =
    '<div class="grid grid-2">' +
      '<div class="card"><div class="card-head"><h3>我的账号</h3><span class="more">' + esc(ROLE_TEXT[a.role] || '管理员') + '</span></div><div class="card-body">' +
        '<div class="field"><label>账号名称（可自行修改）</label><input class="input" id="pName" value="' + esc(a.name) + '" /></div>' +
        '<button class="btn btn-ghost btn-sm" data-act="saveProfile">保存名称</button>' +
        '<div class="divider"></div>' +
        '<div class="row-2">' +
          '<div class="field"><label>原密码</label><input class="input" type="password" id="pOld" placeholder="当前登录密码" /></div>' +
          '<div class="field"><label>新密码（至少 4 位）</label><input class="input" type="password" id="pNew" placeholder="新密码" /></div>' +
        '</div>' +
        '<button class="btn btn-primary btn-sm" data-act="savePassword">修改密码</button>' +
      '</div></div>' +
      '<div class="card"><div class="card-head"><h3>基础信息</h3></div><div class="card-body">' +
        '<div class="field"><label>中心名称</label><input class="input" id="sCenter" value="' + esc(d.centerName) + '" /></div>' +
        '<div class="field"><label>团队（逗号分隔）</label><input class="input" id="sTeams" value="' + esc(d.teams.join('，')) + '" /></div>' +
        '<div class="field"><label>扫码访问地址</label><input class="input mono" id="sBase" value="' + esc(d.publicBaseUrl || '') + '" placeholder="http://192.168.1.8:5173" />' +
          '<div class="hint">手机扫码需访问电脑的局域网地址；留空则自动使用当前访问地址。当前检测：<b>' + esc(d.lanBase) + '</b></div></div>' +
        '<div class="field"><label>干事 / 管理员默认密码</label><input class="input" id="sPwd" value="' + esc(d.defaultPasscode) + '" /></div>' +
      '</div></div>' +
    '</div>' +
    '<div class="card" style="margin-top:16px"><div class="card-head"><h3>考勤与签到参数</h3></div><div class="card-body">' +
      '<div class="grid grid-3">' +
        '<div class="field"><label>迟到宽限（分钟）</label><input class="input" type="number" min="0" id="sGrace" value="' + d.lateGraceMinutes + '" />' +
          '<div class="hint">签到时间晚于「开始时间 + 宽限」判定为迟到。</div></div>' +
        '<div class="field"><label>签到提前开放（分钟）</label><input class="input" type="number" min="0" id="sBefore" value="' + d.checkinBeforeMinutes + '" /></div>' +
        '<div class="field"><label>结束后可签到（分钟）</label><input class="input" type="number" min="0" id="sAfter" value="' + d.checkinAfterMinutes + '" /></div>' +
      '</div>' +
      '<button class="btn btn-primary" data-act="saveSettings">保存设置</button>' +
    '</div></div>' +
    '<div class="card" style="margin-top:16px"><div class="card-head"><h3>使用指引</h3></div><div class="card-body" style="font-size:12.5px;color:#475469;line-height:2">' +
      '1. 在「账号管理」中新增干事，或用 Excel 一键导入名单并自动生成账号（姓名 + 密码）。<br />' +
      '2. 最高权限管理员可添加二级管理员；二级管理员不能添加或修改管理员账号。<br />' +
      '3. 新建活动时设置「是否允许退出报名」「签到对象」「每人仅签一次」，并可导入签到名单。<br />' +
      '4. 干事在干事端报名；允许退出时可自助退出并留档，不允许时提示一经报名不可退出。<br />' +
      '5. 活动现场展示签到二维码，干事扫码后从名单中选择姓名完成签到。<br />' +
      '6. 会议结束后在「考勤管理」查看出勤 / 迟到 / 请假 / 缺勤，可手动调整并导出 CSV。' +
    '</div></div>';
}

/* ================= 干事端 ================= */

async function renderMemberHome() {
  const d = await api('/api/my');
  const s = d.summary;
  const today = new Date().toISOString().slice(0, 10);
  const upcoming = d.records
    .filter((r) => r.date >= today)
    .sort((a, b) => (a.date + (a.startTime || '')).localeCompare(b.date + (b.startTime || '')));
  const todo = d.records.filter((r) => r.date >= today && r.signupStatus !== 'signed');

  const list = upcoming.length
    ? '<div class="list">' + upcoming.map((r) =>
        '<div class="list-row"><div>' +
          '<div class="ttl">' + typeBadge(r.type) + ' ' + esc(r.title) + '</div>' +
          '<div class="sb">' + fmtDate(r.date) + ' ' + esc(fmtTimeRange(r)) + (r.location ? ' · ' + esc(r.location) : '') + '</div>' +
        '</div><div class="right">' +
          (r.signupStatus === 'signed' ? '<span class="badge ok">已报名</span>' : '<span class="badge line">未报名</span>') +
          (r.leaveStatus === 'pending' ? ' <span class="badge warn">请假审核中</span>' : '') +
        '</div></div>'
      ).join('') + '</div>'
    : emptyBox('暂无待参加的活动');

  const todoList = todo.length
    ? '<div class="list">' + todo.slice(0, 4).map((r) =>
        '<div class="list-row"><div><div class="ttl">' + esc(r.title) + '</div>' +
        '<div class="sb">' + fmtDate(r.date) + ' ' + esc(fmtTimeRange(r)) + '</div></div>' +
        '<div class="right"><button class="btn btn-primary btn-sm" data-act="signup" data-id="' + r.id + '" data-allow="' + (r.allowWithdraw !== false ? '1' : '0') + '">立即报名</button></div></div>'
      ).join('') + '</div>'
    : emptyBox('所有可报名活动都已报名，赞！', '✓');

  contentEl().innerHTML =
    '<div class="card" style="margin-bottom:16px;background:linear-gradient(120deg,#13224a,#1b3a7a 60%,#1d5cff);color:#fff;border:0">' +
      '<div class="card-body" style="padding:22px 24px">' +
        '<div style="font-size:12.5px;color:#a9bde6">' + esc(STATE.me.centerName) + ' · 干事工作台</div>' +
        '<div style="font-size:24px;font-weight:650;margin:8px 0 6px">' + esc(d.member.name) + '，欢迎回来</div>' +
        '<div style="font-size:12.5px;color:#c3d2ee">所属团队：' + esc(d.member.team) + ' · 当前出勤率 <b style="color:#fff">' + s.rate + '%</b></div>' +
      '</div></div>' +
    '<div class="grid grid-4" style="margin-bottom:16px">' +
      statCard('出勤率', s.rate + '<small>%</small>', '统计 ' + s.total + ' 场', 'ok', ICON.check) +
      statCard('迟到', s.late + '<small>次</small>', '以签到时间为准', 'warn', ICON.clock) +
      statCard('请假', s.leave + '<small>次</small>', '已批准', 'info', ICON.clipboard) +
      statCard('缺勤', s.absent + '<small>次</small>', '未签到且未请假', 'danger', ICON.user) +
    '</div>' +
    '<div class="grid grid-side">' +
      '<div class="card"><div class="card-head"><h3>我的近期安排</h3><span class="more" data-act="nav" data-view="myEvents" style="cursor:pointer">去报名 ›</span></div>' +
        '<div class="card-body" style="padding-top:4px">' + list + '</div></div>' +
      '<div class="card"><div class="card-head"><h3>待办：还没报名的活动</h3></div>' +
        '<div class="card-body" style="padding-top:4px">' + todoList + '</div></div>' +
    '</div>';
}

async function renderMemberEvents() {
  const d = await api('/api/events');
  const list = sortEvents(d.events);
  const cards = list.map((e) => {
    const closed = e.status !== 'open';
    const allowWithdraw = e.allowWithdraw !== false;
    const acts = [];
    if (e.signupStatus === 'signed') {
      if (allowWithdraw) {
        acts.push('<button class="btn btn-ghost btn-sm" data-act="withdraw" data-id="' + e.id + '">退出报名</button>');
      } else {
        acts.push('<span class="badge line">报名后不可退出</span>');
      }
    } else if (!closed) {
      acts.push('<button class="btn btn-primary btn-sm" data-act="signup" data-id="' + e.id + '" data-allow="' + (allowWithdraw ? '1' : '0') + '">报名参加</button>');
    }
    if (e.leaveStatus !== 'approved' && e.leaveStatus !== 'pending') {
      acts.push('<button class="btn btn-ghost btn-sm" data-act="applyLeave" data-id="' + e.id + '">请假</button>');
    }
    return '<div class="card event-card">' +
      '<div><h3>' + esc(e.title) + '</h3>' +
        '<div style="margin-top:7px;display:flex;gap:6px;flex-wrap:wrap">' + typeBadge(e.type) +
          (closed ? '<span class="badge line">报名已关闭</span>' : '<span class="badge ok">报名中</span>') +
          (allowWithdraw ? '<span class="badge line">可退出报名</span>' : '<span class="badge warn">报名后不可退出</span>') +
          (e.signupStatus === 'signed' ? '<span class="badge ok">已报名</span>' : e.signupStatus === 'withdrawn' ? '<span class="badge warn">已退出报名</span>' : '') +
          (e.checkedIn ? '<span class="badge brand">已签到</span>' : '') +
          leaveBadge(e.leaveStatus) +
        '</div>' +
      '</div>' +
      '<div class="meta">' +
        '<span>🗓 ' + fmtDate(e.date) + ' ' + esc(fmtTimeRange(e)) + '</span>' +
        (e.location ? '<span>📍 ' + esc(e.location) + '</span>' : '') +
        (e.signupDeadline ? '<span>报名截止 ' + esc(e.signupDeadline.replace('T', ' ')) + '</span>' : '') +
      '</div>' +
      (e.description ? '<div style="font-size:12.5px;color:#8893a7;line-height:1.7">' + esc(e.description) + '</div>' : '') +
      '<div class="stats">' +
        '<div><b>' + e.signedCount + '</b>已报名</div>' +
        '<div><b>' + e.checkinCount + '</b>已签到</div>' +
        '<div><b>' + (e.attendance ? (ATT[e.attendance] || {}).label || '—' : '—') + '</b>考勤状态</div>' +
      '</div>' +
      '<div class="acts">' + (acts.join('') || '<span style="font-size:12.5px;color:#8893a7">暂无可执行操作</span>') + '</div>' +
    '</div>';
  }).join('');

  contentEl().innerHTML = list.length
    ? '<div class="grid grid-2">' + cards + '</div>'
    : '<div class="card">' + emptyBox('暂时没有已发布的活动') + '</div>';
}

async function renderMemberRecords() {
  const d = await api('/api/my');
  const rows = sortEvents(d.records).map((r) => {
    const signupTxt = r.signupStatus === 'signed' ? '<span class="badge ok">已报名</span>'
      : r.signupStatus === 'withdrawn' ? '<span class="badge warn">已退出</span><div class="sb" style="font-size:11px;color:#e04146">已留档，影响后续活动报名' + (r.withdrawReason ? '：' + esc(r.withdrawReason) : '') + '</div>'
      : '<span class="badge line">未报名</span>';
    return '<tr><td class="strong">' + esc(r.title) + '<div class="sb" style="font-size:11px;color:#8893a7">' + typeBadge(r.type) + '</div></td>' +
      '<td>' + fmtDate(r.date) + ' ' + esc(fmtTimeRange(r)) + '</td>' +
      '<td>' + signupTxt + '</td>' +
      '<td>' + (r.checkedIn ? '<span class="badge ok">已签到</span><div class="sb" style="font-size:11px;color:#8893a7">' + fmtStamp(r.checkinAt) + '</div>' : '<span class="badge line">未签到</span>') + '</td>' +
      '<td>' + (r.attendanceStatus ? attBadge(r.attendanceStatus, r.lateMinutes ? ' ' + r.lateMinutes + '分钟' : '') : '—') + '</td></tr>';
  }).join('');

  contentEl().innerHTML =
    '<div class="card"><div class="card-head"><h3>我参与的全部活动</h3><span class="more">含报名、退出与签到记录</span></div>' +
      '<div class="card-body" style="padding:6px 8px 16px">' +
        (d.records.length
          ? '<div class="table-wrap"><table><thead><tr><th>活动 / 会议</th><th>时间</th><th>报名状态</th><th>签到</th><th>考勤</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
          : emptyBox('暂无记录')) +
      '</div></div>';
}

async function renderMemberAttendance() {
  const d = await api('/api/my');
  const s = d.summary;
  const abnormal = d.records.filter((r) => ['late', 'leave', 'absent'].includes(r.attendanceStatus));
  const rows = abnormal.map((r) =>
    '<tr><td class="strong">' + esc(r.title) + '</td>' +
    '<td>' + fmtDate(r.date) + ' ' + esc(fmtTimeRange(r)) + '</td>' +
    '<td>' + attBadge(r.attendanceStatus) + (r.lateMinutes ? ' ' + r.lateMinutes + ' 分钟' : '') + '</td>' +
    '<td>' + (r.checkinAt ? fmtStamp(r.checkinAt) : '—') + '</td></tr>'
  ).join('');

  contentEl().innerHTML =
    '<div class="grid grid-4" style="margin-bottom:16px">' +
      statCard('出勤率', s.rate + '<small>%</small>', '统计 ' + s.total + ' 场', 'ok', ICON.check) +
      statCard('出勤', s.present + '<small>次</small>', '正常签到', 'info', ICON.check) +
      statCard('迟到', s.late + '<small>次</small>', '超出宽限时间', 'warn', ICON.clock) +
      statCard('缺勤 / 请假', s.absent + ' / ' + s.leave, '缺勤需说明原因', 'danger', ICON.user) +
    '</div>' +
    '<div class="card"><div class="card-head"><h3>异常考勤明细</h3><span class="more">迟到 · 请假 · 缺勤</span></div>' +
      '<div class="card-body" style="padding:6px 8px 16px">' +
        (abnormal.length
          ? '<div class="table-wrap"><table><thead><tr><th>活动 / 会议</th><th>时间</th><th>考勤状态</th><th>签到时间</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
          : emptyBox('没有迟到、请假或缺勤记录，表现很棒！', '✓')) +
      '</div></div>' +
    '<div class="hint" style="margin-top:14px;font-size:12px;color:#8893a7">考勤记录由主任在系统中统一维护，如有异议请及时联系主任核对。</div>';
}

/* ================= 视图注册 ================= */

const VIEWS = {
  dashboard: renderDashboard,
  events: renderEventsAdmin,
  attendance: renderAttendanceAdmin,
  leaves: renderLeavesAdmin,
  accounts: renderAccountsAdmin,
  settings: renderSettings,
  home: renderMemberHome,
  myEvents: renderMemberEvents,
  myRecords: renderMemberRecords,
  myAttendance: renderMemberAttendance
};

/* ================= 事件委托 ================= */

const ACTIONS = {
  nav: (el) => go(el.dataset.view),
  logout: async () => {
    await api('/api/auth/logout', 'POST', {});
    location.href = '/login';
  },
  goSettings: () => go('settings'),
  closeModal: () => closeModal(),
  filterType: (el) => {
    STATE.filterType = el.dataset.t;
    renderEventsAdmin();
  },
  newEvent: () => openEventForm(null),
  editEvent: (el) => openEventForm(el.dataset.id),
  delEvent: async (el) => {
    if (!confirm('确定删除该活动？报名、签到与考勤记录将一并删除。')) return;
    try {
      await api('/api/events/' + el.dataset.id, 'DELETE');
      toast('已删除');
      go('events');
    } catch (e) { toast(e.message, true); }
  },
  eventDetail: (el) => openEventDetail(el.dataset.id, el.dataset.tab || 'signups'),
  detailTab: (el) => {
    STATE.detail.tab = el.dataset.tab;
    renderDetailModal();
  },
  showQr: (el) => showQr(el.dataset.id),
  copyQr: () => {
    const v = $('#qrLink').value;
    navigator.clipboard.writeText(v).then(() => toast('链接已复制'), () => toast('复制失败，请手动选择复制', true));
  },
  forceCheckin: async (el) => {
    const on = el.dataset.on === '1';
    try {
      await api('/api/events/' + el.dataset.id, 'PUT', { checkin: { forceOpen: on } });
      closeModal();
      toast(on ? '已手动开启签到' : '已结束签到');
      go(STATE.view);
    } catch (e) { toast(e.message, true); }
  },
  printQr: async (el) => {
    const d = await api('/api/events/' + el.dataset.id + '/qr');
    const w = window.open('', '_blank');
    w.document.write('<html><head><title>签到二维码</title><meta charset="utf-8"><style>body{font-family:"PingFang SC","Microsoft YaHei";text-align:center;padding:40px}h1{font-size:20px}p{color:#666;font-size:13px}#qr{width:340px;margin:20px auto}</style></head><body><h1>' + esc(d.title || '') + '</h1><div id="qr">' + d.svg + '</div><p>扫码签到：选择所属团队 → 填写姓名 → 提交（每人限签一次）</p><p style="font-size:11px;color:#999">' + esc(d.url) + '</p><script>location.hash="";setTimeout(function(){window.print()},400)<\/script></body></html>');
    w.document.close();
  },
  saveEvent: (el) => saveEvent(el.dataset.id),
  toggleTeam: (el) => el.classList.toggle('on'),
  reviewLeave: async (el) => {
    try {
      await api('/api/leaves/' + el.dataset.id + '/review', 'POST', { status: el.dataset.status });
      toast('已' + (el.dataset.status === 'approved' ? '通过' : '驳回'));
      if (STATE.detail && el.dataset.event) {
        await openEventDetail(el.dataset.event, 'leaves');
      } else if (STATE.view === 'dashboard' || STATE.view === 'leaves') {
        go(STATE.view);
      }
    } catch (e) { toast(e.message, true); }
  },
  delCheckin: async (el) => {
    if (!confirm('删除这条签到记录？')) return;
    try {
      await api('/api/events/' + el.dataset.id + '/checkins/' + el.dataset.cid, 'DELETE');
      toast('已删除');
      await openEventDetail(el.dataset.id, 'checkins');
    } catch (e) { toast(e.message, true); }
  },
  newMember: () => openMemberForm(null, 'member'),
  newAdmin: () => openMemberForm(null, 'admin'),
  editMember: async (el) => {
    const d = await api('/api/members');
    const m = d.members.find((x) => x.id === el.dataset.id);
    openMemberForm(m);
  },
  saveMember: (el) => saveMember(el.dataset.id),
  accountTab: (el) => {
    STATE.accountTab = el.dataset.tab;
    renderAccountsAdmin();
  },
  pickImport: (el) => pickFile(el.dataset.kind, el.dataset.id),
  formImportRoster: () => importRosterToForm(),
  formClearRoster: () => {
    STATE.formRoster = [];
    const box = document.getElementById('fRosterBody');
    if (box) box.innerHTML = rosterBoxHtml();
    toast('已清空名单，保存后生效');
  },
  clearRoster: async (el) => {
    if (!confirm('清空该活动的签到名单？清空后恢复为自由签到。')) return;
    try {
      await api('/api/events/' + el.dataset.id + '/roster', 'DELETE');
      toast('名单已清空');
      await openEventDetail(el.dataset.id, 'roster');
    } catch (e) { toast(e.message, true); }
  },
  openAccount: () => {
    const a = STATE.me.account;
    modalShell(
      '账号设置',
      '<div class="field"><label>账号名称（可自行修改）</label><input class="input" id="acName" value="' + esc(a.name) + '" />' +
        '<div class="hint">修改后登录页显示的名称同步更新。</div></div>' +
      '<button class="btn btn-primary btn-sm" data-act="saveProfile">保存名称</button>' +
      '<div class="divider"></div>' +
      '<div class="row-2">' +
        '<div class="field"><label>原密码</label><input class="input" type="password" id="acOld" placeholder="当前登录密码" /></div>' +
        '<div class="field"><label>新密码（至少 4 位）</label><input class="input" type="password" id="acNew" placeholder="新密码" /></div>' +
      '</div>' +
      '<button class="btn btn-ghost btn-sm" data-act="savePassword">修改密码</button>' +
      '<div class="hint" style="margin-top:12px">忘记密码可联系最高权限管理员在「账号管理」中重置。</div>',
      '<button class="btn btn-ghost" data-act="closeModal">关闭</button>'
    );
  },
  saveProfile: async () => {
    try {
      const r = await api('/api/me/profile', 'POST', { name: $('#acName') ? $('#acName').value : $('#pName').value });
      STATE.me.account = r.account;
      toast('名称已更新');
      closeModal();
      renderNav();
      go(STATE.view);
    } catch (e) { toast(e.message, true); }
  },
  savePassword: async () => {
    const oldP = $('#acOld') ? $('#acOld').value : $('#pOld').value;
    const newP = $('#acNew') ? $('#acNew').value : $('#pNew').value;
    if (!oldP || !newP) return toast('请填写原密码与新密码', true);
    try {
      await api('/api/me/password', 'POST', { oldPasscode: oldP, newPasscode: newP });
      toast('密码已修改，请牢记新密码');
      closeModal();
    } catch (e) { toast(e.message, true); }
  },
  resetPwd: async (el) => {
    if (!confirm('将该账号密码重置为默认密码？')) return;
    try {
      const d = await api('/api/members/' + el.dataset.id + '/passcode', 'POST', {});
      toast('密码已重置为 ' + d.passcode);
      go('accounts');
    } catch (e) { toast(e.message, true); }
  },
  toggleMember: async (el) => {
    const active = el.dataset.active === '1';
    try {
      await api('/api/members/' + el.dataset.id, 'PUT', { active });
      toast(active ? '已启用' : '已停用');
      go('accounts');
    } catch (e) { toast(e.message, true); }
  },
  addTeam: async () => {
    const v = $('#newTeam').value.trim();
    if (!v) return toast('请输入团队名称', true);
    const d = await api('/api/settings');
    if (d.teams.includes(v)) return toast('团队已存在', true);
    try {
      await api('/api/settings', 'PUT', { teams: d.teams.concat(v) });
      toast('已添加团队');
      go('accounts');
    } catch (e) { toast(e.message, true); }
  },
  delTeam: async (el) => {
    const t = el.dataset.t;
    const d = await api('/api/settings');
    if (!confirm('删除团队「' + t + '」？已有干事所属团队不会改变。')) return;
    try {
      await api('/api/settings', 'PUT', { teams: d.teams.filter((x) => x !== t) });
      toast('已删除');
      go('accounts');
    } catch (e) { toast(e.message, true); }
  },
  saveSettings: async () => {
    const payload = {
      centerName: $('#sCenter').value.trim(),
      teams: $('#sTeams').value.split(/[,，]/).map((s) => s.trim()).filter(Boolean),
      publicBaseUrl: $('#sBase').value.trim(),
      defaultPasscode: $('#sPwd').value.trim(),
      lateGraceMinutes: $('#sGrace').value,
      checkinBeforeMinutes: $('#sBefore').value,
      checkinAfterMinutes: $('#sAfter').value
    };
    try {
      await api('/api/settings', 'PUT', payload);
      toast('设置已保存');
      go('settings');
    } catch (e) { toast(e.message, true); }
  },
  signup: (el) => {
    const id = el.dataset.id;
    const allow = el.dataset.allow !== '0';
    modalShell(
      '确认报名',
      (allow
        ? '<div style="font-size:14px;line-height:2">活动允许临时退出。请<b>再次确认个人时间安排</b>后报名，确保能按时到场参与。</div>' +
          '<div class="hint" style="margin-top:10px">如确需退出，请尽早点击「退出报名」，系统会记录退出情况并提示影响后续活动报名。</div>'
        : '<div style="font-size:14px;line-height:2">本活动<b>一经报名不允许退出</b>，请再次确认个人时间安排后报名。</div>' +
          '<div class="hint" style="margin-top:10px">如临时有事无法参加，请提交请假申请由主任审批。</div>'),
      '<button class="btn btn-ghost" data-act="closeModal">再想想</button>' +
      '<button class="btn btn-primary" data-act="doSignup" data-id="' + id + '">确认报名</button>'
    );
  },
  doSignup: async (el) => {
    try {
      await api('/api/events/' + el.dataset.id + '/signup', 'POST', {});
      closeModal();
      toast('报名成功');
      go(STATE.view);
    } catch (e) { toast(e.message, true); }
  },
  withdraw: (el) => {
    const id = el.dataset.id;
    modalShell(
      '退出报名',
      '<div class="ck-note" style="display:flex;gap:8px;background:#fff4e2;color:#8a5a00;border-radius:11px;padding:11px 13px;font-size:12px;line-height:1.7;margin-bottom:14px">' +
        '<span>⚠️</span><span>退出报名会生成<b>退出记录</b>并同步到主任端，<b>会影响后续活动的参与与报名</b>。</span></div>' +
      '<div class="field"><label>退出原因（会记录在案）</label>' +
        '<textarea class="textarea" id="wdReason" placeholder="如：临时有课 / 与考试冲突"></textarea></div>' +
        '<div class="hint">退出后名额将释放，请确认已无法参加再提交。</div>',
      '<button class="btn btn-ghost" data-act="closeModal">取消</button>' +
        '<button class="btn btn-danger" data-act="doWithdraw" data-id="' + id + '">确认退出</button>'
    );
  },
  doWithdraw: async (el) => {
    try {
      await api('/api/events/' + el.dataset.id + '/withdraw', 'POST', { reason: $('#wdReason').value.trim() });
      closeModal();
      toast('已退出报名，记录已留档');
      go(STATE.view);
    } catch (e) { toast(e.message, true); }
  },
  applyLeave: (el) => {
    const id = el.dataset.id;
    modalShell(
      '申请请假',
      '<div class="field"><label>请假事由</label>' +
        '<textarea class="textarea" id="lvReason" placeholder="如：身体不适 / 需参加课程考试"></textarea></div>' +
        '<div class="hint">提交后需主任审批，通过后该场考勤记为「请假」。</div>',
      '<button class="btn btn-ghost" data-act="closeModal">取消</button>' +
        '<button class="btn btn-primary" data-act="doLeave" data-id="' + id + '">提交申请</button>'
    );
  },
  doLeave: async (el) => {
    try {
      await api('/api/events/' + el.dataset.id + '/leave', 'POST', { reason: $('#lvReason').value.trim() });
      closeModal();
      toast('请假申请已提交，等待主任审批');
      go(STATE.view);
    } catch (e) { toast(e.message, true); }
  }
};

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) {
    if (e.target.id === 'mask') closeModal();
    return;
  }
  const act = el.dataset.act;
  if (!ACTIONS[act]) return;
  e.preventDefault();
  ACTIONS[act](el);
});

document.addEventListener('change', async (e) => {
  const el = e.target.closest('[data-change]');
  if (!el) return;
  if (el.dataset.change === 'setAtt') {
    try {
      await api('/api/events/' + el.dataset.id + '/attendance', 'POST', {
        memberId: el.dataset.m,
        status: el.value
      });
      toast('考勤状态已更新');
      await openEventDetail(el.dataset.id, 'attendance');
    } catch (err) { toast(err.message, true); }
  }
});

/* ================= 启动 ================= */

(async function boot() {
  try {
    const me = await api('/api/me');
    STATE.me = me;
    STATE.teams = me.teams || [];
    STATE.isOwner = !!me.isOwner;
    if (me.isAdmin) {
      try {
        const lv = await api('/api/leaves');
        STATE.pendingLeaves = lv.leaves.filter((l) => l.status === 'pending').length;
      } catch (e) { /* ignore */ }
      go('dashboard');
    } else {
      go('home');
    }
  } catch (err) {
    location.href = '/login';
  }
})();
