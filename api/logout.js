import { clearCookie } from './_lib.js';

export default function handler(req, res) {
  res.setHeader('Set-Cookie', clearCookie());
  res.json({ ok: true });
}
