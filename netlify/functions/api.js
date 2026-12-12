'use strict';

const { Readable } = require('stream');
const { handle } = require('../../server');

function norm(p) {
  const m = '/.netlify/functions/';
  if (p.indexOf(m) !== 0) return p;
  const r = p.slice(m.length);
  if (r === 'api' || r === 'api/') return '/api';
  return r.indexOf('api/') === 0 ? '/' + r : '/api/' + r;
}

exports.handler = async (event) => {
  const h = Object.assign({}, event.headers || {});
  if (!h.host) h.host = h['x-forwarded-host'] || 'localhost';
  const buf = event.body
    ? Buffer.from(event.body, event.isBase64Encoded ? 'base64' : 'utf8')
    : Buffer.alloc(0);
  const req = Readable.from(buf.length ? [buf] : []);
  req.headers = h;
  req.method = event.httpMethod;
  req.url = norm(event.path || '/') + (event.rawQuery ? '?' + event.rawQuery : '');
  req.socket = { remoteAddress: h['x-forwarded-for'] || '' };
  const out = { status: 200, headers: {}, body: '' };
  const res = {
    setHeader: (k, v) => {
      out.headers[k] = v;
    },
    writeHead: (s, hd) => {
      out.status = s;
      Object.assign(out.headers, hd || {});
      return res;
    },
    end: (c) => {
      if (c !== undefined && c !== null) {
        out.body = Buffer.isBuffer(c) ? c.toString('utf8') : String(c);
      }
    }
  };
  await handle(req, res);
  return { statusCode: out.status, headers: out.headers, body: out.body };
};
