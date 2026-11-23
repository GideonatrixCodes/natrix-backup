const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = __dirname;
const PUBLIC = path.join(ROOT, 'public');
const DATA = path.join(ROOT, 'data');
const ORDERS_FILE = path.join(DATA, 'orders.json');
const PORT = Number(process.env.PORT || 8787);
const CURRENCY = String(process.env.STORE_CURRENCY || 'ZAR').toUpperCase();
const PRICE = Number(process.env.BEAT_PRICE || '250.00');
const PRICE_MINOR = Math.round(PRICE * 100);
const PAYPAL_CURRENCY = String(process.env.PAYPAL_CURRENCY || 'USD').toUpperCase();
const PAYPAL_PRICE = Number(process.env.PAYPAL_PRICE || '0');
const PAYPAL_MINOR = Math.round(PAYPAL_PRICE * 100);
const PAYPAL_SUPPORTED = new Set(['AUD','BRL','CAD','CNY','CZK','DKK','EUR','HKD','HUF','ILS','JPY','MYR','MXN','TWD','NZD','NOK','PHP','PLN','GBP','SGD','SEK','CHF','THB','USD']);
const PAYPAL_READY = !!(process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_CLIENT_SECRET && process.env.PAYPAL_WEBHOOK_ID && PAYPAL_PRICE > 0 && PAYPAL_SUPPORTED.has(PAYPAL_CURRENCY));
const BEAT_NAME = process.env.BEAT_NAME || 'Sunday Morning';
const BEAT_FILE = path.resolve(ROOT, process.env.BEAT_FILE || './private-beat/sunday-morning.mp3');
const TOKEN_TTL = Math.max(5, Number(process.env.DOWNLOAD_TOKEN_TTL_MINUTES || 30)) * 60 * 1000;
const PAYPAL_BASE = process.env.PAYPAL_MODE === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com';

fs.mkdirSync(DATA, { recursive: true });
if (!fs.existsSync(ORDERS_FILE)) fs.writeFileSync(ORDERS_FILE, '{}', { flag: 'wx' });
let orders = JSON.parse(fs.readFileSync(ORDERS_FILE, 'utf8'));

function saveOrders() {
  const tmp = ORDERS_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(orders, null, 2));
  fs.renameSync(tmp, ORDERS_FILE);
}
function json(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', chunk => { body += chunk; if (body.length > 100_000) { reject(new Error('Request too large')); req.destroy(); } });
    req.on('end', () => { try { resolve(body ? JSON.parse(body) : {}); } catch { reject(new Error('Invalid JSON')); } });
    req.on('error', reject);
  });
}
function emailOk(email) { return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254; }
function newOrder(email, provider) {
  const id = 'cozy_' + crypto.randomUUID().replaceAll('-', '');
  const amount = provider === 'paypal' ? PAYPAL_MINOR : PRICE_MINOR;
  const currency = provider === 'paypal' ? PAYPAL_CURRENCY : CURRENCY;
  orders[id] = { id, email, provider, amount, currency, status: 'pending', createdAt: new Date().toISOString() };
  saveOrders();
  return orders[id];
}
function paidOrder(order) {
  if (order.status !== 'paid') {
    order.status = 'paid';
    order.paidAt = new Date().toISOString();
    order.downloadToken = crypto.randomBytes(32).toString('hex');
    order.downloadExpiresAt = Date.now() + TOKEN_TTL;
    saveOrders();
  }
  return order;
}
function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const aa = Buffer.from(a), bb = Buffer.from(b);
  return aa.length === bb.length && crypto.timingSafeEqual(aa, bb);
}
function verifyPaystackWebhook(raw, headers) {
  const modern = headers['paystack-signature'];
  const signingSecret = process.env.PAYSTACK_WEBHOOK_SECRET;
  if (modern && signingSecret) {
    const parts = Object.fromEntries(modern.split(',').map(part => {
      const i = part.indexOf('=');
      return i > 0 ? [part.slice(0, i).trim(), part.slice(i + 1).trim()] : ['', ''];
    }).filter(([k]) => k));
    const timestamp = Number(parts.t);
    if (!Number.isFinite(timestamp) || Math.abs(Date.now() / 1000 - timestamp) > 300) return false;
    const expected = crypto.createHmac('sha512', signingSecret).update(String(parts.t) + '.').update(raw).digest('hex');
    const signatures = modern.split(',').filter(p => p.trim().startsWith('v1=')).map(p => p.trim().slice(3).split(':').pop());
    return signatures.some(sig => safeEqual(sig, expected));
  }
  const legacy = headers['x-paystack-signature'];
  if (legacy && process.env.PAYSTACK_SECRET_KEY) {
    const expected = crypto.createHmac('sha512', process.env.PAYSTACK_SECRET_KEY).update(raw).digest('hex');
    return safeEqual(legacy, expected);
  }
  return false;
}
async function paypalAccessToken() {
  const id = process.env.PAYPAL_CLIENT_ID, secret = process.env.PAYPAL_CLIENT_SECRET;
  if (!id || !secret) throw new Error('PayPal credentials are not configured');
  const auth = Buffer.from(id + ':' + secret).toString('base64');
  const r = await fetch(PAYPAL_BASE + '/v1/oauth2/token', { method: 'POST', headers: { Authorization: 'Basic ' + auth, 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=client_credentials' });
  const d = await r.json();
  if (!r.ok || !d.access_token) throw new Error('PayPal authentication failed');
  return d.access_token;
}
async function paypalRequest(url, options = {}) {
  const token = await paypalAccessToken();
  const r = await fetch(PAYPAL_BASE + url, { ...options, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', ...(options.headers || {}) } });
  const d = await r.json();
  if (!r.ok) throw new Error(d.message || 'PayPal request failed');
  return d;
}
async function verifyPaypalWebhook(req, event) {
  if (!process.env.PAYPAL_WEBHOOK_ID) return false;
  const h = req.headers;
  const result = await paypalRequest('/v1/notifications/verify-webhook-signature', {
    method: 'POST',
    body: JSON.stringify({
      auth_algo: h['paypal-auth-algo'], cert_url: h['paypal-cert-url'],
      transmission_id: h['paypal-transmission-id'], transmission_sig: h['paypal-transmission-sig'],
      transmission_time: h['paypal-transmission-time'], webhook_id: process.env.PAYPAL_WEBHOOK_ID,
      webhook_event: event
    })
  });
  return result.verification_status === 'SUCCESS';
}
function markPaystackPaid(reference, data) {
  const order = Object.values(orders).find(o => o.provider === 'paystack' && o.reference === reference);
  if (!order || data.status !== 'success' || Number(data.amount) !== order.amount || String(data.currency).toUpperCase() !== order.currency || data.reference !== reference) return null;
  return paidOrder(order);
}
async function route(req, res) {
  const url = new URL(req.url, 'http://localhost');
  if (req.method === 'GET' && url.pathname === '/api/store') {
    return json(res, 200, { name: BEAT_NAME, price: PRICE, currency: CURRENCY, paystackReady: !!process.env.PAYSTACK_SECRET_KEY, paypalReady: PAYPAL_READY, paypalPrice: PAYPAL_PRICE, paypalCurrency: PAYPAL_CURRENCY });
  }
  if (req.method === 'POST' && url.pathname === '/api/paystack/initialize') {
    try {
      if (!process.env.PAYSTACK_SECRET_KEY) return json(res, 503, { error: 'Paystack is not configured yet' });
      const body = await readBody(req);
      if (!emailOk(body.email)) return json(res, 400, { error: 'Enter a valid email address' });
      const order = newOrder(body.email, 'paystack');
      const callback = (process.env.PUBLIC_BASE_URL || 'http://localhost:' + PORT).replace(/\/$/, '') + '/';
      const r = await fetch('https://api.paystack.co/transaction/initialize', {
        method: 'POST', headers: { Authorization: 'Bearer ' + process.env.PAYSTACK_SECRET_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: order.email, amount: order.amount, currency: order.currency, reference: order.id, callback_url: callback, metadata: { order_id: order.id, product: BEAT_NAME } })
      });
      const d = await r.json();
      if (!r.ok || !d.status || !d.data?.authorization_url) throw new Error(d.message || 'Paystack could not initialize checkout');
      order.reference = d.data.reference; saveOrders();
      return json(res, 200, { authorization_url: d.data.authorization_url });
    } catch (e) { return json(res, 500, { error: e.message }); }
  }
  if (req.method === 'GET' && url.pathname.startsWith('/api/paystack/verify/')) {
    try {
      const reference = decodeURIComponent(url.pathname.split('/').pop());
      const order = Object.values(orders).find(o => o.provider === 'paystack' && o.reference === reference);
      if (!order) return json(res, 404, { error: 'Order not found' });
      const r = await fetch('https://api.paystack.co/transaction/verify/' + encodeURIComponent(reference), { headers: { Authorization: 'Bearer ' + process.env.PAYSTACK_SECRET_KEY } });
      const d = await r.json();
      const paid = d.status && markPaystackPaid(reference, d.data || {});
      if (!paid) return json(res, 402, { message: 'Payment has not been confirmed. Your download remains locked.' });
      return json(res, 200, { download_url: '/download/' + paid.downloadToken });
    } catch (e) { return json(res, 500, { error: e.message }); }
  }
  if (req.method === 'POST' && url.pathname === '/webhooks/paystack') {
    const chunks = []; for await (const chunk of req) chunks.push(chunk);
    const raw = Buffer.concat(chunks);
    if (!verifyPaystackWebhook(raw, req.headers)) return json(res, 401, { error: 'Invalid Paystack signature' });
    try {
      const event = JSON.parse(raw.toString('utf8'));
      if (event.event === 'charge.success') markPaystackPaid(event.data?.reference, event.data || {});
      return json(res, 200, { received: true });
    } catch { return json(res, 400, { error: 'Invalid webhook payload' }); }
  }
  if (req.method === 'POST' && url.pathname === '/api/paypal/create-order') {
    try {
      if (!PAYPAL_READY) return json(res, 503, { error: 'PayPal needs API credentials, a webhook ID, and a supported currency with a separate price in .env' });
      const body = await readBody(req);
      if (!emailOk(body.email)) return json(res, 400, { error: 'Enter a valid email address' });
      const order = newOrder(body.email, 'paypal');
      const base = (process.env.PUBLIC_BASE_URL || 'http://localhost:' + PORT).replace(/\/$/, '');
      const d = await paypalRequest('/v2/checkout/orders', { method: 'POST', body: JSON.stringify({
        intent: 'CAPTURE', purchase_units: [{ reference_id: order.id, custom_id: order.id, description: BEAT_NAME, amount: { currency_code: order.currency, value: (order.amount / 100).toFixed(2) } }],
        application_context: { brand_name: 'The Cozy Room', user_action: 'PAY_NOW', return_url: base + '/', cancel_url: base + '/?cancelled=1' }
      }) });
      order.paypalOrderId = d.id; saveOrders();
      const approve = d.links?.find(x => x.rel === 'approve')?.href;
      if (!approve) throw new Error('PayPal did not return an approval link');
      return json(res, 200, { approval_url: approve });
    } catch (e) { return json(res, 500, { error: e.message }); }
  }
  if (req.method === 'POST' && url.pathname === '/api/paypal/capture') {
    try {
      const body = await readBody(req);
      const order = Object.values(orders).find(o => o.provider === 'paypal' && o.paypalOrderId === body.orderId);
      if (!order) return json(res, 404, { error: 'PayPal order not found' });
      if (order.status === 'paid') return json(res, 200, { download_url: '/download/' + order.downloadToken });
      const d = await paypalRequest('/v2/checkout/orders/' + encodeURIComponent(body.orderId) + '/capture', { method: 'POST', body: '{}' });
      const unit = d.purchase_units?.[0];
      const capture = unit?.payments?.captures?.[0];
      if (d.status !== 'COMPLETED' || capture?.status !== 'COMPLETED' || Number(capture.amount?.value) !== Number((order.amount / 100).toFixed(2)) || capture.amount?.currency_code !== order.currency) {
        return json(res, 402, { message: 'PayPal has not confirmed the full payment. Your download remains locked.' });
      }
      paidOrder(order);
      return json(res, 200, { download_url: '/download/' + order.downloadToken });
    } catch (e) { return json(res, 500, { error: e.message }); }
  }
  if (req.method === 'POST' && url.pathname === '/webhooks/paypal') {
    try {
      const event = await readBody(req);
      if (!(await verifyPaypalWebhook(req, event))) return json(res, 401, { error: 'Invalid PayPal webhook signature' });
      if (event.event_type === 'PAYMENT.CAPTURE.COMPLETED') {
        const orderId = event.resource?.supplementary_data?.related_ids?.order_id;
        const order = Object.values(orders).find(o => o.provider === 'paypal' && o.paypalOrderId === orderId);
        const amt = event.resource?.amount;
        if (order && event.resource?.status === 'COMPLETED' && Number(amt?.value) === Number((order.amount / 100).toFixed(2)) && amt?.currency_code === order.currency) paidOrder(order);
      }
      return json(res, 200, { received: true });
    } catch (e) { return json(res, 400, { error: e.message }); }
  }
  if (req.method === 'GET' && url.pathname.startsWith('/download/')) {
    const token = url.pathname.slice('/download/'.length);
    const order = Object.values(orders).find(o => o.status === 'paid' && o.downloadToken && safeEqual(o.downloadToken, token));
    if (!order || order.downloadExpiresAt < Date.now()) return json(res, 403, { error: 'Download link is invalid or expired' });
    if (!fs.existsSync(BEAT_FILE)) return json(res, 503, { error: 'The owner has not uploaded the beat file yet' });
    res.writeHead(200, { 'Content-Type': 'audio/mpeg', 'Content-Disposition': 'attachment; filename="' + path.basename(BEAT_FILE).replace(/"/g, '') + '"', 'Cache-Control': 'no-store' });
    return fs.createReadStream(BEAT_FILE).pipe(res);
  }
  if (req.method === 'GET') {
    const file = url.pathname === '/' ? 'index.html' : url.pathname.replace(/^\/+/, '');
    const target = path.resolve(PUBLIC, file);
    if (!target.startsWith(PUBLIC + path.sep) && target !== path.join(PUBLIC, 'index.html')) return json(res, 403, { error: 'Forbidden' });
    if (!fs.existsSync(target) || !fs.statSync(target).isFile()) return json(res, 404, { error: 'Not found' });
    const type = target.endsWith('.html') ? 'text/html; charset=utf-8' : target.endsWith('.css') ? 'text/css' : 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff' });
    return fs.createReadStream(target).pipe(res);
  }
  return json(res, 404, { error: 'Not found' });
}
http.createServer((req, res) => route(req, res).catch(e => { if (!res.headersSent) json(res, 500, { error: 'Internal server error' }); })).listen(PORT, '127.0.0.1', () => console.log('The Cozy Room listening on http://127.0.0.1:' + PORT));
