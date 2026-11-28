import crypto from 'node:crypto';
import { guard, redis, pipeline, str, num, date, url, name } from './_lib.js';

const REG = ['', 'soon', 'open', 'lottery', 'full'];
const MAX_GPX = 3_500_000; // znaků base64 (gzip), aby se vešlo do limitu požadavku Vercelu

function cleanTrack(t) {
  if (!t || !Array.isArray(t.pts) || t.pts.length < 2) return null;
  const pts = t.pts.slice(0, 800).map(p => Array.isArray(p) ? p.slice(0, 4).map(v => (v === null ? null : Number(v))) : null)
    .filter(p => p && isFinite(p[0]) && isFinite(p[1]));
  return pts.length > 1 ? { pts, km: num(t.km), dplus: num(t.dplus) } : null;
}

export default async function handler(req, res) {
  if (!guard(req, res)) return;

  if (req.method === 'DELETE') {
    const id = str(req.query.id, 80);
    if (!id) return res.status(400).json({ error: 'id' });
    const keys = (await redis('HKEYS', 'uz:ucast')) || [];
    const mine = keys.filter(k => k.startsWith(id + '|'));
    await pipeline([['HDEL', 'uz:races', id], ['HDEL', 'uz:gpx', id], ...(mine.length ? [['HDEL', 'uz:ucast', ...mine]] : [])]);
    return res.json({ ok: true });
  }
  if (req.method !== 'POST') return res.status(405).end();

  const b = req.body || {};
  const i = b.race || {};
  const id = /^[\w-]{1,80}$/.test(i.id || '') ? i.id : crypto.randomUUID();
  const prev = await redis('HGET', 'uz:races', id).then(v => (v ? JSON.parse(v) : null));

  const r = {
    id, kind: i.kind === 'route' ? 'route' : 'race',
    name: str(i.name, 120), place: str(i.place, 120), date: date(i.date),
    km: num(i.km), dplus: num(i.dplus), limitH: num(i.limitH), price: str(i.price, 60),
    regDeadline: date(i.regDeadline), reg: REG.includes(i.reg) ? i.reg : '',
    itra: str(i.itra, 60), qual: str(i.qual, 120), web: url(i.web), mapUrl: url(i.mapUrl),
    notes: str(i.notes, 3000),
    track: prev ? prev.track : null, hasGpx: prev ? !!prev.hasGpx : false, gpxName: prev ? prev.gpxName || '' : '',
    addedBy: prev ? prev.addedBy : name(b.by), updatedAt: Date.now(),
  };
  if (!r.name || (r.kind === 'race' && !r.date)) return res.status(400).json({ error: 'name_date' });

  const cmds = [];
  if (b.track) {
    r.track = cleanTrack(b.track);
    r.gpxName = str(b.gpxName, 80);
    if (typeof b.gpx === 'string' && b.gpx.length <= MAX_GPX && /^[A-Za-z0-9+/=]+$/.test(b.gpx)) {
      cmds.push(['HSET', 'uz:gpx', id, b.gpx]); r.hasGpx = true;
    } else { cmds.push(['HDEL', 'uz:gpx', id]); r.hasGpx = false; }
  }
  if (b.removeGpx) { r.track = null; r.hasGpx = false; r.gpxName = ''; cmds.push(['HDEL', 'uz:gpx', id]); }
  cmds.push(['HSET', 'uz:races', id, JSON.stringify(r)]);
  await pipeline(cmds);
  res.json({ ok: true, race: r });
}
