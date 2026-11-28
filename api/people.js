import { guard, redis, name } from './_lib.js';

export default async function handler(req, res) {
  if (!guard(req, res)) return;
  if (req.method !== 'POST') return res.status(405).end();
  const who = name(req.body && req.body.name);
  if (!who) return res.status(400).json({ error: 'name' });
  await redis('SADD', 'uz:people', who);
  res.json({ ok: true });
}
