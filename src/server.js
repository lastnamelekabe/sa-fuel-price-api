require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
const createApp = require('./app');
const syncPrices = require('./sync');

const { DATABASE_URL, ADMIN_API_KEY, PORT = 3000, SEED_DATA, FULTANK_API_KEY } = process.env;
if (!DATABASE_URL || !ADMIN_API_KEY) {
  console.error('DATABASE_URL and ADMIN_API_KEY are required (see .env.example)');
  process.exit(1);
}

const db = new Pool({ connectionString: DATABASE_URL });
db.on('error', (err) => console.error('idle database client error', err.message));
const sql = (file) => fs.readFileSync(path.join(__dirname, '..', 'db', file), 'utf8');

async function main() {
  await db.query(sql('schema.sql')); // idempotent: covers Railway, which has no init scripts
  if (SEED_DATA === 'true') await db.query(sql('seed.sql'));
  const server = createApp({ db, adminKey: ADMIN_API_KEY })
    .listen(PORT, () => console.log(`listening on :${PORT}`));
  if (FULTANK_API_KEY) {
    const sync = () => syncPrices(db, FULTANK_API_KEY)
      .then((n) => console.log(`synced ${n} prices`))
      .catch((err) => console.error('price sync failed:', err.message));
    sync();
    setInterval(sync, 24 * 60 * 60 * 1000).unref();
  }
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => server.close(() => db.end()));
  }
}

main().catch((err) => {
  console.error('startup failed:', err.message || err.code);
  process.exit(1);
});
