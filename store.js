'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

// 云端持久化（可选）：配置 Upstash Redis REST 后，数据另存一份到云端，容器重启不丢
const REMOTE_URL = (process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '').replace(/\/$/, '');
const REMOTE_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '';
const REMOTE_KEY = process.env.REMOTE_DB_KEY || 'ssc:db';

const DEFAULT_TEAMS = ['竞赛组', '宣传组', '后勤组', '志愿组'];

let db = null;
let flushTimer = null;
let dirty = false;
const SERVERLESS = !!process.env.VERCEL;

function nowISO() {
  return new Date().toISOString();
}

function uid(prefix) {
  return prefix + '_' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex');
}

function hash(text) {
  return crypto.createHash('sha256').update(String(text)).digest('hex');
}

function seed() {
  return {
    settings: {
      centerName: '赛事服务中心（二处）',
      teams: DEFAULT_TEAMS.slice(),
      lateGraceMinutes: 10,
      checkinBeforeMinutes: 30,
      checkinAfterMinutes: 60,
      defaultPasscode: '1234'
    },
    members: [
      {
        id: 'm_owner',
        name: '主任',
        team: '',
        role: 'owner',
        passcode: 'admin123',
        active: true,
        createdAt: new Date().toISOString()
      }
    ],
    events: [],
    signups: [],
    checkins: [],
    leaves: [],
    overrides: [],
    sessions: {},
    logs: []
  };
}

function mergeRaw(raw) {
  db = Object.assign(seed(), raw);
  db.settings = Object.assign(seed().settings, raw.settings || {});
  // 旧版本数据：没有管理员账号时补一个最高权限账号
  if (!Array.isArray(db.members)) db.members = [];
  if (!db.members.some((m) => m.role === 'owner' || m.role === 'admin')) {
    db.members.unshift(seed().members[0]);
  }
  db.members.forEach((m) => {
    if (!m.role) m.role = 'member';
    if (m.active === undefined) m.active = true;
  });
  db.events.forEach((e) => {
    if (e.allowWithdraw === undefined) e.allowWithdraw = true;
    if (!Array.isArray(e.roster)) e.roster = [];
  });
  return db;
}

function load() {
  if (db) return db;
  try {
    if (fs.existsSync(DB_FILE)) {
      mergeRaw(JSON.parse(fs.readFileSync(DB_FILE, 'utf8')));
      save();
    } else {
      db = seed();
      save();
    }
  } catch (err) {
    console.error('[store] 数据文件读取失败，已重建：', err.message);
    db = seed();
    save();
  }
  return db;
}

/* ---------- 云端存储（Upstash Redis REST） ---------- */

async function remoteCmd(args) {
  const res = await fetch(REMOTE_URL, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + REMOTE_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify(args)
  });
  const json = await res.json();
  if (json && json.error) throw new Error(json.error);
  return json ? json.result : null;
}

function scheduleRemoteSave() {
  if (!REMOTE_URL || !REMOTE_TOKEN) return;
  dirty = true;
  // Serverless 环境下不能延迟写：函数返回后可能被冻结，由 flush() 在响应前写入
  if (SERVERLESS) return;
  if (flushTimer) clearTimeout(flushTimer);
  flushTimer = setTimeout(() => {
    flushTimer = null;
    writeRemote();
  }, 500);
}

async function writeRemote() {
  if (!dirty || !db) return;
  dirty = false;
  try {
    await remoteCmd(['SET', REMOTE_KEY, JSON.stringify(db)]);
  } catch (err) {
    dirty = true;
    console.error('[store] 云端保存失败：', err.message);
  }
}

// 响应前调用：把尚未写入云端的改动立即落地
async function flush() {
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  await writeRemote();
}

// 启动时优先从云端加载，云端无数据则用本地文件
async function init() {
  if (REMOTE_URL && REMOTE_TOKEN) {
    try {
      const raw = await remoteCmd(['GET', REMOTE_KEY]);
      if (raw) {
        mergeRaw(JSON.parse(raw));
        save();
        console.log('[store] 已从云端加载数据');
        return db;
      }
      console.log('[store] 云端暂无数据，初始化后写入');
    } catch (err) {
      console.error('[store] 云端读取失败，改用本地数据：', err.message);
    }
  }
  return load();
}

function save() {
  if (!db) return;
  if (!SERVERLESS) {
    try {
      if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
      const tmp = DB_FILE + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
      fs.renameSync(tmp, DB_FILE);
    } catch (err) {
      console.error('[store] 本地保存失败：', err.message);
    }
  }
  scheduleRemoteSave();
}

function data() {
  return load();
}

function log(action, detail) {
  const d = data();
  d.logs.unshift({ id: uid('log'), action, detail, at: nowISO() });
  d.logs = d.logs.slice(0, 500);
}

/* ---------- 时间工具 ---------- */

// 组合日期与时刻为本地时间 Date
function eventStart(event) {
  if (!event || !event.date) return null;
  const time = event.startTime || '00:00';
  const d = new Date(event.date + 'T' + time + ':00');
  return isNaN(d.getTime()) ? null : d;
}

function eventEnd(event) {
  if (!event || !event.date) return null;
  const base = eventStart(event);
  if (!base) return null;
  if (event.endTime) {
    const e = new Date(event.date + 'T' + event.endTime + ':00');
    if (!isNaN(e.getTime())) {
      if (e < base) e.setDate(e.getDate() + 1); // 跨零点
      return e;
    }
  }
  return new Date(base.getTime() + 2 * 60 * 60 * 1000);
}

function minutesBetween(a, b) {
  return Math.round((b.getTime() - a.getTime()) / 60000);
}

module.exports = {
  data,
  save,
  flush,
  load,
  init,
  uid,
  hash,
  log,
  nowISO,
  eventStart,
  eventEnd,
  minutesBetween,
  DB_FILE,
  DATA_DIR
};
