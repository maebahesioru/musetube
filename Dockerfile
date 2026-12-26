FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg python3 python3-venv libglib2.0-0 libgl1 && rm -rf /var/lib/apt/lists/*
# NSFW moderation (NudeNet, fully local) — see src/lib/moderation.ts
RUN python3 -m venv /opt/moderation-venv && /opt/moderation-venv/bin/pip install --no-cache-dir onnxruntime nudenet
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm install --no-audit --no-fund
COPY . .
RUN npm run build
ENV NODE_ENV=production PORT=3100
EXPOSE 3100
CMD ["npm", "run", "start"]
