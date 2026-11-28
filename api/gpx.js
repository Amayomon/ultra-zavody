import zlib from 'node:zlib';
import { guard, redis, str } from './_lib.js';

export default async function handler(req, res) {
  if (!guard(req, res)) return;
  const id = str(req.query.id, 80);
  const [b64, raw] = await Promise.all([redis('HGET', 'uz:gpx', id), redis('HGET', 'uz:races', id)]);
  if (!b64) return res.status(404).send('GPX nenalezeno');
  const r = raw ? JSON.parse(raw) : {};
  const file = (r.gpxName || id + '.gpx').replace(/[^\w.\-]+/g, '_');
  res.setHeader('Content-Type', 'application/gpx+xml; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${file.endsWith('.gpx') ? file : file + '.gpx'}"`);
  res.send(zlib.gunzipSync(Buffer.from(b64, 'base64')));
}
