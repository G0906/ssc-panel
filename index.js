'use strict';

// Vercel Serverless Function 入口：复用 server.js 的请求处理逻辑
const { handle } = require('../server');

module.exports = (req, res) => handle(req, res);
