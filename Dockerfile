FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg python3 python3-venv libglib2.0-0 libgl1 curl ca-certificates && rm -rf /var/lib/apt/lists/*
# NSFW moderation (NudeNet, fully local) — see src/lib/moderation.ts
RUN python3 -m venv /opt/moderation-venv && /opt/moderation-venv/bin/pip install --no-cache-dir onnxruntime nudenet
# Auto-transcription (faster-whisper, fully local) — see src/lib/transcription.ts
# av is pinned: newer PyAV removed an argument faster-whisper relies on.
RUN python3 -m venv /opt/transcribe-venv && /opt/transcribe-venv/bin/pip install --no-cache-dir faster-whisper "av==12.3.0" \
  && /opt/transcribe-venv/bin/python -c "from faster_whisper import WhisperModel; WhisperModel('small', device='cpu', compute_type='int8')"
# Haas-ja-v1.0-Ternary plain-text transcription — see src/lib/haas.ts
RUN python3 -m venv /opt/haas-venv && /opt/haas-venv/bin/pip install --no-cache-dir --index-url https://download.pytorch.org/whl/cpu --extra-index-url https://pypi.org/simple torch \
  && /opt/haas-venv/bin/pip install --no-cache-dir "numpy>=1.26" "safetensors>=0.5" "sentencepiece>=0.2" "soundfile>=0.12" "scipy>=1.11"
RUN mkdir -p /opt/haas \
  && curl -sL -o /opt/haas/haas.py https://huggingface.co/StudioYebisu-ship-it/Haas-ja-v1.0-Ternary/resolve/main/haas.py \
  && curl -sL -o /opt/haas/packing.py https://huggingface.co/StudioYebisu-ship-it/Haas-ja-v1.0-Ternary/resolve/main/packing.py \
  && curl -sL -o /opt/haas/haas-ja-ternary.safetensors https://huggingface.co/StudioYebisu-ship-it/Haas-ja-v1.0-Ternary/resolve/main/haas-ja-ternary.safetensors \
  && echo "d213d05ce39b86a345ed165eec036d3620b040c0945ca66508297b98d3b5d84f  /opt/haas/haas-ja-ternary.safetensors" | sha256sum -c -
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm install --no-audit --no-fund
COPY . .
RUN npm run build
ENV NODE_ENV=production PORT=3100
EXPOSE 3100
CMD ["npm", "run", "start"]
