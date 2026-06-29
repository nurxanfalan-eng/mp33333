const express = require('express');
const cors = require('cors');
const path = require('path');
const { exec, execSync, spawnSync } = require('child_process');
const fs = require('fs');
const https = require('https');

const app = express();
const PORT = process.env.PORT || 3000;
const NODE_ENV = process.env.NODE_ENV || 'development';

// ────────────────────────────────────────────
// Middleware
// ────────────────────────────────────────────
app.use(cors({ origin: '*' }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// ────────────────────────────────────────────
// Paths
// ────────────────────────────────────────────
const BIN_DIR = path.join(__dirname, 'bin');
const TEMP_DIR = path.join(__dirname, 'tmp');

[BIN_DIR, TEMP_DIR].forEach(d => {
  if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
});

// ────────────────────────────────────────────
// Dependency detection helpers
// ────────────────────────────────────────────
function tryExec(cmd) {
  try {
    const r = spawnSync(cmd.split(' ')[0], cmd.split(' ').slice(1), { timeout: 5000, encoding: 'utf8' });
    return r.status === 0;
  } catch (e) { return false; }
}

function getYtDlpPath() {
  const candidates = [
    path.join(BIN_DIR, 'yt-dlp'),
    '/usr/local/bin/yt-dlp',
    '/usr/bin/yt-dlp',
    '/home/user/.local/bin/yt-dlp',
  ];
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) {
        spawnSync(p, ['--version'], { timeout: 5000 });
        return p;
      }
    } catch (e) {}
  }
  // Try PATH
  try {
    spawnSync('yt-dlp', ['--version'], { timeout: 5000 });
    return 'yt-dlp';
  } catch (e) {}
  return null;
}

function getFfmpegPath() {
  const candidates = [
    '/usr/bin/ffmpeg',
    '/usr/local/bin/ffmpeg',
    '/opt/homebrew/bin/ffmpeg',
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      try {
        spawnSync(p, ['-version'], { timeout: 5000 });
        return p;
      } catch (e) {}
    }
  }
  try {
    spawnSync('ffmpeg', ['-version'], { timeout: 5000 });
    return 'ffmpeg';
  } catch (e) {}
  // Fallback to npm package
  try {
    const inst = require('@ffmpeg-installer/ffmpeg');
    if (inst.path && fs.existsSync(inst.path)) return inst.path;
  } catch (e) {}
  return null;
}

// ────────────────────────────────────────────
// Install yt-dlp automatically
// ────────────────────────────────────────────
async function ensureYtDlp() {
  let p = getYtDlpPath();
  if (p) {
    console.log(`✅ yt-dlp: ${p}`);
    return p;
  }

  console.log('⬇️  Downloading yt-dlp...');
  const dest = path.join(BIN_DIR, 'yt-dlp');
  const downloadUrl = 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp';

  return new Promise((resolve) => {
    const follow = (url, redirects = 0) => {
      if (redirects > 5) return resolve(null);
      const mod = url.startsWith('https') ? https : require('http');
      const file = fs.createWriteStream(dest);
      mod.get(url, (res) => {
        if ([301, 302, 303, 307, 308].includes(res.statusCode)) {
          file.close();
          fs.unlinkSync(dest);
          return follow(res.headers.location, redirects + 1);
        }
        res.pipe(file);
        file.on('finish', () => {
          file.close();
          try {
            fs.chmodSync(dest, '755');
            spawnSync(dest, ['--version'], { timeout: 5000 });
            console.log('✅ yt-dlp installed to', dest);
            resolve(dest);
          } catch (e) {
            console.error('❌ yt-dlp test failed:', e.message);
            resolve(null);
          }
        });
      }).on('error', (e) => {
        console.error('❌ yt-dlp download error:', e.message);
        try { fs.unlinkSync(dest); } catch (_) {}
        resolve(null);
      });
    };
    follow(downloadUrl);
  });
}

// ────────────────────────────────────────────
// Global tool references
// ────────────────────────────────────────────
let YT_DLP = null;
let FFMPEG = null;

// ────────────────────────────────────────────
// Temp file cleanup (every 5 min)
// ────────────────────────────────────────────
function cleanTemp() {
  try {
    const now = Date.now();
    fs.readdirSync(TEMP_DIR).forEach(f => {
      const fp = path.join(TEMP_DIR, f);
      try {
        if (now - fs.statSync(fp).mtimeMs > 15 * 60 * 1000) fs.unlinkSync(fp);
      } catch (_) {}
    });
  } catch (_) {}
}
setInterval(cleanTemp, 5 * 60 * 1000);

// ────────────────────────────────────────────
// Helper
// ────────────────────────────────────────────
function fmtDuration(sec) {
  if (!sec) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function safeName(s) {
  return (s || 'music')
    .replace(/[^\w\s\-\.]/g, '')
    .replace(/\s+/g, '_')
    .substring(0, 100) || 'music';
}

// ────────────────────────────────────────────
// STATUS endpoint
// ────────────────────────────────────────────
app.get('/api/status', (req, res) => {
  const ytdlp = getYtDlpPath();
  const ffmpeg = getFfmpegPath();

  let ytdlpVer = null, ffmpegVer = null;
  if (ytdlp) {
    try { ytdlpVer = spawnSync(ytdlp, ['--version'], { encoding: 'utf8', timeout: 5000 }).stdout.trim(); } catch (_) {}
  }
  if (ffmpeg) {
    try {
      const out = spawnSync(ffmpeg, ['-version'], { encoding: 'utf8', timeout: 5000 }).stdout;
      ffmpegVer = (out.match(/ffmpeg version (\S+)/) || [])[1] || 'found';
    } catch (_) {}
  }

  res.json({
    status: 'ok',
    ytdlp: { found: !!ytdlp, version: ytdlpVer },
    ffmpeg: { found: !!ffmpeg, version: ffmpegVer },
    ready: !!ytdlp && !!ffmpeg
  });
});

// ────────────────────────────────────────────
// SEARCH endpoint
// ────────────────────────────────────────────
app.get('/api/search', (req, res) => {
  const q = (req.query.q || '').trim();
  if (!q) return res.status(400).json({ error: 'Axtarış sözü daxil edin' });

  const ytdlp = YT_DLP || getYtDlpPath();
  if (!ytdlp) {
    return res.status(503).json({ error: 'Server hələ hazırlanır. 30 saniyə sonra yenidən cəhd edin.' });
  }

  // Search YouTube via yt-dlp (no API key needed)
  const cmd = `"${ytdlp}" "ytsearch15:${q}" --flat-playlist --dump-json --no-warnings --skip-download --ignore-errors --extractor-args "youtube:player_client=android" 2>/dev/null`;

  exec(cmd, { maxBuffer: 20 * 1024 * 1024, timeout: 45000 }, (err, stdout) => {
    if (!stdout && err) {
      console.error('Search error:', err.message);
      return res.status(500).json({ error: 'Axtarış uğursuz oldu. Yenidən cəhd edin.' });
    }

    const results = [];
    const lines = (stdout || '').trim().split('\n');
    for (const line of lines) {
      if (!line.trim()) continue;
      try {
        const d = JSON.parse(line);
        if (!d.id || !d.title) continue;
        results.push({
          id: d.id,
          title: d.title,
          thumbnail: d.thumbnail || `https://i.ytimg.com/vi/${d.id}/hqdefault.jpg`,
          duration: fmtDuration(d.duration),
          channel: d.channel || d.uploader || d.channel_id || 'YouTube',
          url: `https://www.youtube.com/watch?v=${d.id}`
        });
      } catch (_) {}
    }

    res.json({ results, total: results.length });
  });
});

// ────────────────────────────────────────────
// DOWNLOAD endpoint — converts to MP3 via yt-dlp + ffmpeg
// ────────────────────────────────────────────
app.get('/api/download', (req, res) => {
  const { id, title } = req.query;
  if (!id) return res.status(400).json({ error: 'Video ID tələb olunur' });

  const ytdlp = YT_DLP || getYtDlpPath();
  if (!ytdlp) {
    return res.status(503).json({ error: 'yt-dlp hazır deyil. Bir az sonra yenidən cəhd edin.' });
  }

  const ffmpeg = FFMPEG || getFfmpegPath();
  const videoUrl = `https://www.youtube.com/watch?v=${id}`;
  const ts = Date.now();
  const outTemplate = path.join(TEMP_DIR, `${id}_${ts}.%(ext)s`);
  const expectedMp3 = path.join(TEMP_DIR, `${id}_${ts}.mp3`);

  console.log(`⬇️  Download request: ${title} [${id}]`);

  // Build the yt-dlp command with bot-bypass options
  const ffmpegArgs = ffmpeg ? `--ffmpeg-location "${path.dirname(ffmpeg)}"` : '';
  const cmd = [
    `"${ytdlp}"`,
    `"${videoUrl}"`,
    '-x',
    '--audio-format mp3',
    '--audio-quality 192K',
    ffmpegArgs,
    '--no-playlist',
    '--no-warnings',
    '--ignore-errors',
    '--retries 5',
    '--fragment-retries 5',
    // Use Android client to bypass bot check (no cookies needed)
    '--extractor-args "youtube:player_client=android"',
    `--output "${outTemplate}"`,
    '2>&1'
  ].filter(Boolean).join(' ');

  console.log('CMD:', cmd);

  exec(cmd, { maxBuffer: 100 * 1024 * 1024, timeout: 180000 }, (err, stdout) => {
    console.log('yt-dlp stdout:', (stdout || '').substring(0, 800));

    // Find the output file (could be .mp3 directly or need to find it)
    let outFile = null;

    // Check expected mp3 path first
    if (fs.existsSync(expectedMp3)) {
      outFile = expectedMp3;
    } else {
      // Search for any file with the id_ts prefix
      const prefix = `${id}_${ts}`;
      try {
        const found = fs.readdirSync(TEMP_DIR).find(f => f.startsWith(prefix));
        if (found) outFile = path.join(TEMP_DIR, found);
      } catch (_) {}
    }

    if (!outFile || !fs.existsSync(outFile)) {
      if (err) console.error('yt-dlp error:', err.message);
      let userMsg = 'MP3 faylı yaradıla bilmədi.';
      const out = stdout || '';
      if (out.includes('Video unavailable')) userMsg = 'Bu video mövcud deyil.';
      else if (out.includes('Private video')) userMsg = 'Bu video gizlidir.';
      else if (out.includes('members-only')) userMsg = 'Bu video üzvlərə aiddir.';
      else if (out.includes('age')) userMsg = 'Yaş məhdudiyyəti olan video.';
      else if (out.includes('ffmpeg') || out.includes('FFmpeg')) userMsg = 'FFmpeg serverdə tapılmadı. Administrator ilə əlaqə saxlayın.';
      else if (out.includes('HTTP Error 429')) userMsg = 'YouTube sorğu limitini keçdi. 1 dəqiqə sonra yenidən cəhd edin.';
      else if (out.includes('Sign in')) userMsg = 'Bu video giriş tələb edir.';
      return res.status(500).json({ error: userMsg });
    }

    const stat = fs.statSync(outFile);
    console.log(`✅ File ready: ${outFile} (${(stat.size / 1024 / 1024).toFixed(2)} MB)`);

    const downloadName = `${safeName(title)}.mp3`;
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(downloadName)}`);
    res.setHeader('Content-Length', stat.size);
    res.setHeader('Cache-Control', 'no-cache');

    const stream = fs.createReadStream(outFile);
    stream.pipe(res);

    const cleanup = () => {
      setTimeout(() => {
        try { if (fs.existsSync(outFile)) fs.unlinkSync(outFile); } catch (_) {}
      }, 10000);
    };

    stream.on('end', cleanup);
    stream.on('close', cleanup);
    stream.on('error', (e) => {
      console.error('Stream error:', e);
      cleanup();
    });
    res.on('close', cleanup);
  });
});

// ────────────────────────────────────────────
// Serve frontend for all other routes
// ────────────────────────────────────────────
app.use((req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ────────────────────────────────────────────
// Startup
// ────────────────────────────────────────────
async function start() {
  console.log('🎵 MusicFinder starting...');
  console.log(`   Node: ${process.version}`);
  console.log(`   ENV: ${NODE_ENV}`);
  console.log(`   PORT: ${PORT}`);

  // Init yt-dlp
  YT_DLP = await ensureYtDlp();
  if (!YT_DLP) {
    console.error('⚠️  yt-dlp NOT available — downloads will fail');
  }

  // Init ffmpeg
  FFMPEG = getFfmpegPath();
  if (!FFMPEG) {
    console.warn('⚠️  ffmpeg not found — trying npm fallback');
    try {
      const inst = require('@ffmpeg-installer/ffmpeg');
      FFMPEG = inst.path;
      if (FFMPEG) console.log(`✅ ffmpeg (npm): ${FFMPEG}`);
    } catch (e) {
      console.error('❌ ffmpeg not available — MP3 conversion will fail');
    }
  } else {
    console.log(`✅ ffmpeg: ${FFMPEG}`);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`\n🚀 Server ready → http://0.0.0.0:${PORT}\n`);
  });
}

start().catch(err => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
