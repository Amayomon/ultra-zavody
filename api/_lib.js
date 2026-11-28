// Sdílené pomocné funkce pro API. Soubory začínající podtržítkem Vercel nevystavuje jako endpointy.
import crypto from 'node:crypto';
import seed from './_seed.js';

const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const PASSWORD = process.env.SITE_PASSWORD || '';
const SECRET = process.env.AUTH_SECRET || ('uz:' + PASSWORD);
const COOKIE = 'uz_session';
const MAX_AGE = 60 * 60 * 24 * 90; // 90 dní

export const configured = () => Boolean(URL_ && TOKEN && PASSWORD);

/* ---------- Upstash Redis přes REST (bez závislostí) ---------- */
export async function redis(...cmd) {
  const r = await fetch(URL_, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmd),
  });
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  return j.result;
}

export async function pipeline(cmds) {
  if (!cmds.length) return [];
  const r = await fetch(URL_ + '/pipeline', {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmds),
  });
  const j = await r.json();
  return j.map(x => { if (x.error) throw new Error(x.error); return x.result; });
}

/* Při prvním spuštění nahraje závody z původní stránky. */
export async function ensureSeed() {
  const done = await redis('SET', 'uz:seeded', '1', 'NX');
  if (done !== 'OK') return;
  const args = [];
  for (const r of seed) args.push(r.id, JSON.stringify(r));
  if (args.length) await redis('HSET', 'uz:races', ...args);
}

/* ---------- Přihlášení ---------- */
const sign = v => crypto.createHmac('sha256', SECRET).update(v).digest('base64url');

export function makeCookie() {
  const exp = Math.floor(Date.now() / 1000) + MAX_AGE;
  const v = `${exp}.${sign(String(exp))}`;
  return `${COOKIE}=${v}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${MAX_AGE}`;
}
export const clearCookie = () => `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

export function isAuthed(req) {
  const raw = (req.headers.cookie || '').split(/;\s*/).find(c => c.startsWith(COOKIE + '='));
  if (!raw || !PASSWORD) return false;
  const [exp, sig] = raw.slice(COOKIE.length + 1).split('.');
  if (!exp || !sig || Number(exp) < Date.now() / 1000) return false;
  const good = sign(exp);
  return sig.length === good.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good));
}

export function checkPassword(p) {
  const a = crypto.createHash('sha256').update(String(p || '')).digest();
  const b = crypto.createHash('sha256').update(PASSWORD).digest();
  return PASSWORD && crypto.timingSafeEqual(a, b);
}

/* Společná obsluha: kontrola konfigurace a přihlášení. Vrací false, když už odpověděla. */
export function guard(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!configured()) { res.status(500).json({ error: 'not_configured' }); return false; }
  if (!isAuthed(req)) { res.status(401).json({ error: 'unauthorized' }); return false; }
  return true;
}

/* ---------- Validace ---------- */
export const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
export const num = v => { const n = Number(v); return v === null || v === '' || !isFinite(n) ? null : n; };
export const date = v => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');
export const url = v => { const s = str(v, 500); return /^https:\/\//i.test(s) ? s : ''; };
export const name = v => str(v, 40).replace(/[|]/g, '').replace(/\s+/g, ' ').trim();
