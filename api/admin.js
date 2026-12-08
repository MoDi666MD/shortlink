const { list, put } = require('@vercel/blob');

const DB_PATH = 'db.json';
const CODE_CHARS = 'abcdefghijkmnpqrstuvwxyz23456789';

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

async function writeDb(db) {
  await put(DB_PATH, JSON.stringify(db), {
    access: 'public',
    allowOverwrite: true,
    addRandomSuffix: false,
    contentType: 'application/json',
    cacheControlMaxAge: 0,
  });
}

function genCode(n) {
  let out = '';
  for (let i = 0; i < n; i++) {
    out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return out;
}

function isValidUrl(value) {
  try {
    const u = new URL(value);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch (e) {
    return false;
  }
}

module.exports = async (req, res) => {
  const expected = process.env.ADMIN_TOKEN;
  if (!expected) {
    res.status(503).json({ error: '管理密钥未配置' });
    return;
  }

  const got = req.headers['x-admin-token'];
  if (!got || String(got) !== expected) {
    res.status(401).json({ error: '密钥不正确' });
    return;
  }

  const db = await readDb();

  if (req.method === 'GET') {
    res.status(200).json({ links: db.links });
    return;
  }

  if (req.method === 'POST') {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const url = String(body.url || '').trim();
    if (!isValidUrl(url)) {
      res.status(400).json({ error: '网址必须是 http 或 https 开头' });
      return;
    }

    let code = String(body.code || '').trim().toLowerCase();
    if (code) {
      if (!/^[a-z0-9_-]{1,32}$/.test(code)) {
        res.status(400).json({ error: '短码只能用字母、数字、- 和 _，长度 1-32' });
        return;
      }
      if (db.links[code]) {
        res.status(409).json({ error: '这个短码已被占用' });
        return;
      }
    } else {
      let tries = 0;
      do {
        code = genCode(5);
        tries++;
      } while (db.links[code] && tries < 50);
    }

    db.links[code] = { url: url, created_at: new Date().toISOString() };
    await writeDb(db);
    res.status(200).json({ code: code, url: url });
    return;
  }

  if (req.method === 'DELETE') {
    const code = String(req.query.code || '').trim().toLowerCase();
    if (!code || !db.links[code]) {
      res.status(404).json({ error: '这个短码不存在' });
      return;
    }
    delete db.links[code];
    await writeDb(db);
    res.status(200).json({ ok: true });
    return;
  }

  res.status(405).json({ error: 'method not allowed' });
};
