const { list } = require('@vercel/blob');

const DB_PATH = 'db.json';

async function readDb() {
  const { blobs } = await list({ prefix: DB_PATH, limit: 10 });
  const hit = blobs.find((b) => b.pathname === DB_PATH);
  if (!hit) return { links: {} };
  const res = await fetch(hit.url, { cache: 'no-store' });
  if (!res.ok) return { links: {} };
  try {
    const data = await res.json();
    return { links: (data && data.links) || {} };
  } catch (e) {
    return { links: {} };
  }
}

module.exports = async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.status(405).send('method not allowed');
    return;
  }

  const code = String(req.query.c || '').trim();
  if (!code) {
    res.status(404).send('缺少短码');
    return;
  }

  const db = await readDb();
  const item = db.links[code];
  if (!item || !item.url) {
    res.status(404).send('这个短链不存在');
    return;
  }

  res.writeHead(301, { Location: item.url, 'Cache-Control': 'no-store' });
  res.end();
};
