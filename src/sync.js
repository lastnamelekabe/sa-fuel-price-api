const URL_BASE = 'https://fultank.co.za/fuel-api/api/simple-current.php';
const FIELDS = { petrol_93: 'ulp93', petrol_95: 'ulp95', diesel_50ppm: 'diesel50', diesel_500ppm: 'diesel500' };

module.exports = async function syncPrices(db, apiKey, fetchFn = fetch) {
  // never put the URL in errors or logs: it contains the key
  const res = await fetchFn(`${URL_BASE}?api_key=${encodeURIComponent(apiKey)}`,
    { signal: AbortSignal.timeout(10000) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) throw new Error(data.message || `provider returned HTTP ${res.status}`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data.effective_date)) throw new Error('bad effective_date from provider');

  const rows = [];
  for (const region of ['inland', 'coastal']) {
    for (const [field, fuel] of Object.entries(FIELDS)) {
      const cents = Math.round(Number(data.fuel_prices?.[region]?.[field]) * 100);
      if (cents > 0 && cents < 1e6) rows.push([fuel, region, cents, data.effective_date]);
    }
  }
  if (!rows.length) throw new Error('provider returned no prices');
  for (const row of rows) {
    await db.query(
      `INSERT INTO fuel_prices (fuel_type, region, price_cents, effective_date) VALUES ($1,$2,$3,$4)
       ON CONFLICT (fuel_type, region, effective_date)
       DO UPDATE SET price_cents = EXCLUDED.price_cents, updated_at = now()`, row);
  }
  return rows.length;
};
