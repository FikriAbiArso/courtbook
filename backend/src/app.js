'use strict';

const path = require('path');
const express = require('express');

const { createDb } = require('./store');
const { authenticate, cors, securityHeaders } = require('./middleware');
const { HttpError } = require('./utils/errors');

const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/users');
const courtRoutes = require('./routes/courts');
const bookingRoutes = require('./routes/bookings');
const dashboardRoutes = require('./routes/dashboard');

const FRONTEND_DIR = path.join(__dirname, '..', '..', 'frontend');

/** Susun aplikasi Express. db bisa diganti saat testing. */
function createApp({ db = createDb() } = {}) {
  const app = express();
  app.disable('x-powered-by');

  app.use(securityHeaders);
  app.use(cors);
  app.use(express.json({ limit: '10kb' }));
  app.use(authenticate(db));

  app.get('/api/health', (req, res) => {
    res.json({ data: { status: 'ok', waktu: new Date().toISOString() } });
  });

  authRoutes.register(app, db);
  userRoutes.register(app, db);
  courtRoutes.register(app, db);
  bookingRoutes.register(app, db);
  dashboardRoutes.register(app, db);

  // endpoint /api yang tidak dikenal -> JSON 404 (bukan halaman HTML)
  app.use('/api', (req, res) => {
    res.status(404).json({ error: { message: 'Endpoint tidak ditemukan.' } });
  });

  // front-end statis dilayani dari folder ../frontend
  app.use(express.static(FRONTEND_DIR));

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err instanceof HttpError) {
      return res.status(err.status).json({ error: { message: err.message, details: err.details } });
    }
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: { message: 'Isi permintaan bukan JSON yang valid.' } });
    }
    if (err.type === 'entity.too.large') {
      return res.status(413).json({ error: { message: 'Isi permintaan terlalu besar.' } });
    }
    console.error(err);
    return res.status(500).json({ error: { message: 'Terjadi kesalahan di server.' } });
  });

  return app;
}

module.exports = { createApp };
