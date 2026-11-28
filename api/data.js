import { guard, redis, pipeline, ensureSeed } from './_lib.js';

const pairs = flat => { const o = []; for (let i = 0; i < (flat || []).length; i += 2) o.push([flat[i], flat[i + 1]]); return o; };
const parse = s => { try { return JSON.parse(s); } catch { return null; } };

export default async function handler(req, res) {
  if (!guard(req, res)) return;
  await ensureSeed();
  const [r, u, p] = await pipeline([['HGETALL', 'uz:races'], ['HGETALL', 'uz:ucast'], ['SMEMBERS', 'uz:people']]);
  res.json({
    races: pairs(r).map(([, v]) => parse(v)).filter(Boolean),
    ucast: pairs(u).map(([, v]) => parse(v)).filter(Boolean),
    people: (p || []).sort((a, b) => a.localeCompare(b, 'cs')),
  });
}
