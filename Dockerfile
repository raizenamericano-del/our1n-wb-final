FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-venv ffmpeg ca-certificates git build-essential \
 && python3 -m venv /opt/ytdlp \
 && /opt/ytdlp/bin/pip install --no-cache-dir 'yt-dlp[default,pin]==2026.11.23' \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package*.json ./
RUN YOUTUBE_DL_SKIP_DOWNLOAD=1 npm ci --omit=dev --no-audit --no-fund \
 && node -e "import('ourin').then(m=>{if(typeof m.makeWASocket!=='function')process.exit(1)})" \
 && /opt/ytdlp/bin/yt-dlp --version && npm cache clean --force
COPY bot ./bot
COPY web ./web
COPY public ./public
ENV NODE_ENV=production DATA_DIR=/data YTDLP_PATH=/opt/ytdlp/bin/yt-dlp
EXPOSE 3000
CMD ["npm", "start"]
