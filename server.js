const path = require('node:path');
const express = require('express');
require('dotenv').config();

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');
const cache = new Map();
const CACHE_TTL = 5 * 60 * 1000;

app.disable('x-powered-by');
app.use(express.static(PUBLIC_DIR, {
  maxAge: process.env.NODE_ENV === 'production' ? '1h' : 0,
  etag: true
}));

function validUsername(value) {
  return typeof value === 'string' && /^[A-Za-z0-9_]{2,16}$/.test(value);
}

app.get('/vendor/skinview3d.js', (req, res) =>
  res.sendFile(path.join(__dirname, 'node_modules/skinview3d/bundles/skinview3d.bundle.js')));

app.get('/api/optifine/:username', async (req, res) => {
  if (!validUsername(req.params.username)) return res.sendStatus(400);
  try {
    const response = await fetch('https://s.optifine.net/capes/' + req.params.username + '.png', { signal: AbortSignal.timeout(6500) });
    if (!response.ok) return res.sendStatus(response.status === 404 ? 404 : 502);
    const png = Buffer.from(await response.arrayBuffer());
    if (png.readUInt32BE(0) !== 0x89504e47) return res.sendStatus(502);
    res.set('Cache-Control', 'public, max-age=300').type('png').send(png);
  } catch {
    res.sendStatus(502);
  }
});

async function fetchJson(url, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        'accept': 'application/json',
        'user-agent': 'UserDB/1.0',
        ...(options.headers || {})
      }
    });
    const text = await response.text();
    let body;
    try {
      body = text ? JSON.parse(text) : {};
    } catch {
      body = { message: text || 'The upstream service returned an invalid response.' };
    }

    if (!response.ok) {
      const error = new Error(body.message || body.error || `Upstream request failed (${response.status}).`);
      error.status = response.status;
      throw error;
    }
    return body;
  } finally {
    clearTimeout(timeout);
  }
}

async function getDonutStats(username) {
  const apiKey = process.env.DONUTSTATS_API_KEY;
  if (!apiKey) {
    return {
      configured: false,
      available: false,
      message: 'Add a DonutStats API key to show live DonutSMP data.'
    };
  }

  try {
    const result = await fetchJson(`https://api.donutstats.cc/v1/player/${encodeURIComponent(username)}`, {
      headers: { 'x-api-key': apiKey }
    });
    return { configured: true, available: true, data: result.data || result };
  } catch (error) {
    if (error.status === 404) {
      return {
        configured: true,
        available: false,
        message: 'No DonutSMP profile was found for this player.'
      };
    }
    return {
      configured: true,
      available: false,
      message: 'DonutSMP data is temporarily unavailable.'
    };
  }
}

app.get('/api/player/:username', async (req, res) => {
  const username = req.params.username.trim();
  if (!validUsername(username)) {
    return res.status(400).json({
      error: 'Enter a valid Java username (2–16 letters, numbers, or underscores).'
    });
  }

  const key = username.toLowerCase();
  const cached = cache.get(key);
  if (cached && Date.now() - cached.time < CACHE_TTL) {
    return res.json({ ...cached.value, cached: true });
  }

  try {
    const [profileResult, donut] = await Promise.all([
      fetchJson(`https://mcprofiles.me/api/player/${encodeURIComponent(username)}`),
      getDonutStats(username)
    ]);

    const profile = profileResult.data || profileResult;
    if (!profile?.uuid || !profile?.username) {
      return res.status(404).json({ error: 'That Minecraft player could not be found.' });
    }

    const value = {
      profile,
      donut,
      fetchedAt: new Date().toISOString(),
      cached: false
    };
    cache.set(key, { time: Date.now(), value });
    return res.json(value);
  } catch (error) {
    const status = error.name === 'AbortError' ? 504 : error.status === 404 ? 404 : 502;
    const message = status === 404
      ? 'That Minecraft player could not be found.'
      : status === 504
        ? 'The lookup took too long. Please try again.'
        : 'Minecraft profile services are unavailable right now. Please try again shortly.';
    return res.status(status).json({ error: message });
  }
});

app.use((req, res) => res.sendFile(path.join(PUBLIC_DIR, 'index.html')));

app.listen(PORT, () => {
  console.log(`UserDB is running at http://localhost:${PORT}`);
});

