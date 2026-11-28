import { guard, redis, pipeline, str, name } from './_lib.js';

const ST = ['zvazuju', 'prihlasen', 'odbehnuto'];

export default async function handler(req, res) {
  if (!guard(req, res)) return;
  if (req.method !== 'POST') return res.status(405).end();
  const b = req.body || {};
  const race = str(b.raceId, 80), who = name(b.name);
  if (!race || !who) return res.status(400).json({ error: 'bad' });
  if (!(await redis('HEXISTS', 'uz:races', race))) return res.status(404).json({ error: 'race' });
  const key = race + '|' + who;
  if (ST.includes(b.status)) {
    await pipeline([['HSET', 'uz:ucast', key, JSON.stringify({ race, name: who, status: b.status, at: Date.now() })], ['SADD', 'uz:people', who]]);
  } else {
    await redis('HDEL', 'uz:ucast', key);
  }
  res.json({ ok: true });
}
