const region = document.getElementById('region');
const msg = document.getElementById('msg');
let chart;
async function load() {
  const res = await fetch(`/api/v1/prices?region=${region.value}&limit=1000`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const rows = (await res.json()).reverse();
  const labels = [...new Set(rows.map((r) => r.effective_date))];
  const datasets = [...new Set(rows.map((r) => r.fuel_type))].map((fuel) => ({
    label: fuel,
    data: labels.map((d) => {
      const row = rows.find((r) => r.fuel_type === fuel && r.effective_date === d);
      return row ? row.price_cents / 100 : null;
    }),
    spanGaps: true,
  }));
  chart?.destroy();
  chart = new Chart(document.getElementById('chart'), {
    type: 'line',
    data: { labels, datasets },
    options: { scales: { y: { title: { display: true, text: 'Rand per litre' } } } },
  });
  msg.textContent = rows.length ? '' : 'No prices yet.';
}
const run = () => load().catch((e) => { msg.textContent = `Could not load: ${e.message}`; });
region.addEventListener('change', run);
run();
