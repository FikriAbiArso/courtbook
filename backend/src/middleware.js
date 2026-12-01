'use strict';

const crypto = require('crypto');
const { unauthorized, forbidden } = require('./utils/errors');

const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 jam

function createSession(db, userId) {
  const token = crypto.randomBytes(24).toString('hex');
  const expires_at = Date.now() + SESSION_TTL_MS;
  db.sessions.set(token, { user_id: userId, expires_at });
  return { token, expires_at };
}

/** Baca header "Authorization: Bearer <token>" dan isi req.user kalau valid. */
function authenticate(db) {
  return (req, res, next) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : null;
    if (token) {
      const session = db.sessions.get(token);
      if (session && session.expires_at > Date.now()) {
        req.user = db.users.find((u) => u.user_id === session.user_id) || null;
        req.token = token;
      } else if (session) {
        db.sessions.delete(token);
      }
    }
    next();
  };
}

function requireAuth(req, res, next) {
  if (!req.user) return next(unauthorized());
  return next();
}

function requireAdmin(req, res, next) {
  if (!req.user) return next(unauthorized());
  if (req.user.peran !== 'Admin GOR') return next(forbidden('Fitur ini hanya untuk Admin GOR.'));
  return next();
}

/** CORS sederhana: aktif kalau CORS_ORIGIN diisi (front-end dihosting di domain lain). */
function cors(req, res, next) {
  const origin = process.env.CORS_ORIGIN;
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      return res.end();
    }
  }
  return next();
}

function securityHeaders(req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  next();
}

function pagination(query) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(query.limit, 10) || 10));
  return { page, limit };
}

function paginate(list, { page, limit }) {
  const total = list.length;
  const start = (page - 1) * limit;
  return {
    data: list.slice(start, start + limit),
    meta: { total, page, limit, total_pages: Math.max(1, Math.ceil(total / limit)) },
  };
}

module.exports = {
  createSession, authenticate, requireAuth, requireAdmin, cors, securityHeaders, pagination, paginate,
};
