'use strict';

/** Error yang membawa status HTTP, supaya error handler bisa membalas dengan JSON rapi. */
class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

const badRequest = (msg, details) => new HttpError(400, msg, details);
const unauthorized = (msg = 'Silakan login terlebih dahulu.') => new HttpError(401, msg);
const forbidden = (msg = 'Anda tidak punya akses ke fitur ini.') => new HttpError(403, msg);
const notFound = (msg = 'Data tidak ditemukan.') => new HttpError(404, msg);
const conflict = (msg, details) => new HttpError(409, msg, details);
const invalid = (details) => new HttpError(422, 'Data yang dikirim belum valid.', details);

module.exports = { HttpError, badRequest, unauthorized, forbidden, notFound, conflict, invalid };
