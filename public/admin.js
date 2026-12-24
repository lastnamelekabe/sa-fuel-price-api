const $ = (id) => document.getElementById(id);
const form = $('form');
let editing = null;

async function call(url, method = 'GET', body) {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json', 'x-api-key': $('key').value },
    body: body && JSON.stringify(body),
  });
  if (!res.ok) throw new Error((await res.json()).error);
  return res.status === 204 ? null : res.json();
}
const report = (e) => { $('msg').textContent = e.message; };

function button(label, onClick) {
  const b = Object.assign(document.createElement('button'), { textContent: label });
  b.addEventListener('click', onClick);
  return b;
}

async function load() {
  const rows = await call('/api/v1/prices');
  $('rows').replaceChildren(...rows.map((r) => {
    const tr = document.createElement('tr');
    for (const v of [r.effective_date, r.fuel_type, r.region, r.price_cents]) tr.insertCell().textContent = v;
    tr.insertCell().append(
      button('Edit', () => {
        editing = r.id;
        for (const k of ['fuel_type', 'region', 'price_cents', 'effective_date']) form.elements[k].value = r[k];
      }),
      button('Delete', () => {
        if (!confirm(`Delete ${r.fuel_type} ${r.region} ${r.effective_date}?`)) return;
        call(`/api/v1/prices/${r.id}`, 'DELETE').then(() => { form.reset(); return load(); }).catch(report);
      }));
    return tr;
  }));
}

form.addEventListener('reset', () => { editing = null; });
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const body = Object.fromEntries(new FormData(form));
  body.price_cents = Number(body.price_cents);
  try {
    await call(`/api/v1/prices${editing ? `/${editing}` : ''}`, editing ? 'PUT' : 'POST', body);
    form.reset();
    $('msg').textContent = 'Saved';
    await load();
  } catch (e) { report(e); }
});
load().catch(report);
