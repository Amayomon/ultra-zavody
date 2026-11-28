import { configured, checkPassword, makeCookie, isAuthed, redis } from './_lib.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!configured()) return res.status(500).json({ error: 'not_configured' });
  if (req.method === 'GET') return res.json({ authed: isAuthed(req) });
  if (req.method !== 'POST') return res.status(405).end();

  // Ochrana proti hádání hesla: max. 10 pokusů za 15 minut z jedné IP.
  const ip = String(req.headers['x-forwarded-for'] || 'x').split(',')[0].trim();
  const key = 'uz:rl:' + ip;
  const n = await redis('INCR', key);
  if (n === 1) await redis('EXPIRE', key, 900);
  if (n > 10) return res.status(429).json({ error: 'too_many' });

  if (!checkPassword(req.body && req.body.password)) return res.status(401).json({ error: 'wrong' });
  await redis('DEL', key);
  res.setHeader('Set-Cookie', makeCookie());
  res.json({ ok: true });
}
