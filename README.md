# 🎵 MusicFinder

YouTube-dan musiqi axtarın və MP3 kimi endirin. Reklamsız, giriş tələb etmədən, tam avtomatik.

## ✨ Xüsusiyyətlər

- 🔍 **Musiqi axtarışı** — ad, sözlər, artist adı ilə axtarın
- 🎵 **MP3 endirmə** — 192kbps keyfiyyətli MP3 kimi endirin
- 🚫 **Reklam yoxdur** — tamamilə reklamsız
- 🔑 **Giriş tələb etmir** — hesab açmağa ehtiyac yoxdur
- ⚡ **Sürətli** — yt-dlp + ffmpeg ilə sürətli çevirmə
- 📱 **Responsive** — mobil və desktop uyğunluğu

## 🛠 Texnologiyalar

- **Backend**: Node.js + Express
- **Musiqi motoru**: yt-dlp + FFmpeg
- **Frontend**: Vanilla JavaScript + CSS
- **Deploy**: Render.com

## 🚀 Local Qurulum

```bash
git clone <repo-url>
cd musicfinder
npm install
npm start
```

Server http://localhost:3000 ünvanında işləyəcək.

## 🌐 Deploy (Render.com)

1. Bu repo-nu Render.com-a bağlayın
2. **Build Command**: `npm install && bash install-deps.sh`
3. **Start Command**: `npm start`
4. **Environment**: `NODE_ENV=production`

Render free plan-da ffmpeg mövcuddur, yt-dlp avtomatik quraşdırılır.

## 📡 API Endpoints

| Endpoint | Method | Parametrlər | Açıqlama |
|----------|--------|-------------|----------|
| `/api/search` | GET | `q=axtarış_sözü` | YouTube-da axtarış |
| `/api/download` | GET | `id=video_id&title=başlıq` | MP3 endirmə |
| `/api/status` | GET | — | Server statusu |

## 🔧 Tələblər

- Node.js >= 18
- yt-dlp (avtomatik quraşdırılır)
- FFmpeg (sistem tərəfindən təmin edilir)
