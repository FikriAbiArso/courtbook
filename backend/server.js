'use strict';

const { createApp } = require('./src/app');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';

const app = createApp();

app.listen(PORT, HOST, () => {
  console.log(`CourtBook berjalan di http://localhost:${PORT}`);
  console.log('API   : /api/health');
  console.log('Web   : /login.html');
});
