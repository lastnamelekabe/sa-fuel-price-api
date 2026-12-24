const path = require('path');
const crypto = require('crypto');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');

const FUELS = ['ulp93', 'ulp95', 'diesel50', 'diesel500', 'paraffin'];
const REGIONS = ['inland', 'coastal'];
const COLS = `id, fuel_type, region, price_cents::float AS price_cents,
  effective_date::text AS effective_date`;

const fail = (status, message) => Object.assign(new Error(message), { status });
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);
const isDate = (s) => /^[1-9]\d{3}-\d{2}-\d{2}$/.test(s) &&
  !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s);

function parsePrice(body = {}) {
  const { fuel_type, region, price_cents, effective_date } = body;
  if (!FUELS.includes(fuel_type)) throw fail(400, `fuel_type must be one of ${FUELS}`);
  if (!REGIONS.includes(region)) throw fail(400, `region must be one of ${REGIONS}`);
  if (typeof price_cents !== 'number' || !(price_cents >= 0.01 && price_cents < 1e6)) {
    throw fail(400, 'price_cents must be a positive number');
  }
  if (typeof effective_date !== 'string' || !isDate(effective_date)) {
    throw fail(400, 'effective_date must be YYYY-MM-DD');
  }
  return [fuel_type, region, price_cents, effective_date];
}

function parseId(value) {
  if (!/^[1-9]\d{0,8}$/.test(value)) throw fail(400, 'invalid id');
  return Number(value);
}

function requireKey(adminKey) {
  const hash = (s) => crypto.createHash('sha256').update(s).digest();
  return (req, res, next) => {
    const given = req.get('x-api-key') || '';
    if (!adminKey || !crypto.timingSafeEqual(hash(given), hash(adminKey))) {
      return next(fail(401, 'invalid or missing API key'));
    }
    next();
  };
}

module.exports = function createApp({ db, adminKey, log = true }) {
  const app = express();
  // upgrade-insecure-requests would break plain-HTTP access on a LAN address
  app.use(helmet({ contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } } }));
  if (log) app.use(morgan('tiny'));
  app.use(express.json({ limit: '10kb' }));

  app.get('/health', wrap(async (req, res) => {
    await db.query('SELECT 1');
    res.json({ status: 'ok' });
  }));

  const api = express.Router();
  const auth = requireKey(adminKey);
  api.use((req, res, next) => (req.method === 'GET' ? cors()(req, res, next) : next()));

  api.get('/prices', wrap(async (req, res) => {
    const where = [];
    const params = [];
    const add = (clause, value) => where.push(`${clause} $${params.push(value)}`);
    const { fuel, region, from, to } = req.query;
    if (fuel !== undefined) {
      if (!FUELS.includes(fuel)) throw fail(400, 'unknown fuel');
      add('fuel_type =', fuel);
    }
    if (region !== undefined) {
      if (!REGIONS.includes(region)) throw fail(400, 'unknown region');
      add('region =', region);
    }
    for (const [value, op] of [[from, '>='], [to, '<=']]) {
      if (value === undefined) continue;
      if (typeof value !== 'string' || !isDate(value)) throw fail(400, 'dates must be YYYY-MM-DD');
      add(`effective_date ${op}`, value);
    }
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 200, 1), 1000);
    const { rows } = await db.query(
      `SELECT ${COLS} FROM fuel_prices ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
       ORDER BY fuel_prices.effective_date DESC, fuel_type, region LIMIT $${params.push(limit)}`,
      params);
    res.json(rows);
  }));

  // latest price already in effect for each fuel and region
  api.get('/prices/latest', wrap(async (req, res) => {
    const { rows } = await db.query(
      `SELECT DISTINCT ON (fuel_type, region) ${COLS} FROM fuel_prices
       WHERE fuel_prices.effective_date <= (now() AT TIME ZONE 'Africa/Johannesburg')::date
       ORDER BY fuel_type, region, fuel_prices.effective_date DESC`);
    res.json(rows);
  }));

  api.post('/prices', auth, wrap(async (req, res) => {
    const { rows } = await db.query(
      `INSERT INTO fuel_prices (fuel_type, region, price_cents, effective_date)
       VALUES ($1,$2,$3,$4) RETURNING ${COLS}`, parsePrice(req.body));
    res.status(201).json(rows[0]);
  }));

  api.put('/prices/:id', auth, wrap(async (req, res) => {
    const id = parseId(req.params.id);
    const { rows } = await db.query(
      `UPDATE fuel_prices SET fuel_type=$1, region=$2, price_cents=$3, effective_date=$4,
       updated_at=now() WHERE id=$5 RETURNING ${COLS}`, [...parsePrice(req.body), id]);
    if (!rows.length) throw fail(404, 'price not found');
    res.json(rows[0]);
  }));

  api.delete('/prices/:id', auth, wrap(async (req, res) => {
    const { rowCount } = await db.query('DELETE FROM fuel_prices WHERE id=$1', [parseId(req.params.id)]);
    if (!rowCount) throw fail(404, 'price not found');
    res.status(204).end();
  }));

  app.use('/api/v1', api);
  app.get('/vendor/chart.js', (req, res) =>
    res.sendFile(path.join(path.dirname(require.resolve('chart.js')), 'chart.umd.js')));
  app.use(express.static(path.join(__dirname, '..', 'public'), { extensions: ['html'] }));
  app.use((req, res, next) => next(fail(404, 'not found')));

  app.use((err, req, res, next) => {
    const status = err.code === '23505' ? 409 : err.status || 500;
    if (status === 500) console.error(err);
    const message = status === 409 ? 'price already exists for that fuel, region and date'
      : status === 500 ? 'internal server error' : err.message;
    res.status(status).json({ error: message });
  });
  return app;
};
