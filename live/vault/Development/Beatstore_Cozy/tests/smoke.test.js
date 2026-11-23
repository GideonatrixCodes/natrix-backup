const assert = require('node:assert/strict');
const BASE = process.env.TEST_BASE_URL || 'http://127.0.0.1:8787';
(async () => {
  let passed = 0;
  async function check(name, fn) { await fn(); passed++; console.log('PASS ' + name); }
  await check('store config endpoint returns single ZAR product', async () => {
    const r = await fetch(BASE + '/api/store'); const d = await r.json();
    assert.equal(r.status, 200); assert.equal(d.currency, 'ZAR'); assert.equal(d.name, 'Sunday Morning');
  });
  await check('homepage serves successfully', async () => {
    const r = await fetch(BASE + '/'); assert.equal(r.status, 200);
    assert.match(await r.text(), /Beats that feel like coming home/);
  });
  await check('Paystack remains unavailable without secret credentials', async () => {
    const r = await fetch(BASE + '/api/paystack/initialize', { method: 'POST', headers: {'content-type':'application/json'}, body: JSON.stringify({email:'buyer@example.com'}) });
    assert.equal(r.status, 503);
  });
  await check('PayPal stays disabled until credentials, webhook and foreign-currency price are configured', async () => {
    const r = await fetch(BASE + '/api/paypal/create-order', { method: 'POST', headers: {'content-type':'application/json'}, body: JSON.stringify({email:'buyer@example.com'}) });
    assert.equal(r.status, 503);
  });
  await check('unverified PayPal webhook is rejected', async () => {
    const r = await fetch(BASE + '/webhooks/paypal', { method: 'POST', headers: {'content-type':'application/json'}, body: JSON.stringify({event_type:'PAYMENT.CAPTURE.COMPLETED'}) });
    assert.equal(r.status, 401);
  });
  await check('unverified Paystack webhook is rejected', async () => {
    const r = await fetch(BASE + '/webhooks/paystack', { method: 'POST', headers: {'content-type':'application/json'}, body: JSON.stringify({event:'charge.success',data:{}}) });
    assert.equal(r.status, 401);
  });
  await check('download is locked without a paid order and valid token', async () => {
    const r = await fetch(BASE + '/download/not-a-real-token'); assert.equal(r.status, 403);
  });
  console.log('RESULT ' + passed + '/7 checks passed');
})().catch(e => { console.error(e); process.exitCode = 1; });
