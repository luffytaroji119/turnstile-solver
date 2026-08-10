FROM node:20-bookworm-slim

ENV DEBIAN_FRONTEND=noninteractive \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    HEADLESS=0 \
    POOL_SIZE=3

RUN apt-get update && apt-get install -y --no-install-recommends \
        python3 python3-pip python3-venv \
        xvfb \
        fonts-liberation fonts-noto-color-emoji \
        libnss3 libnspr4 libdbus-1-3 libatk1.0-0 libatk-bridge2.0-0 \
        libcups2 libdrm2 libxkbcommon0 libxcomposite1 libxdamage1 \
        libxfixes3 libxrandr2 libgbm1 libpango-1.0-0 libcairo2 libasound2 \
        libatspi2.0-0 libxshmfence1 \
        tini \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json package-lock.json* ./
RUN if [ ! -f package-lock.json ]; then npm install --omit=dev; else npm ci --omit=dev; fi

RUN python3 -m pip install --upgrade pip && \
    python3 -m pip install patchright && \
    python3 -m patchright install chromium

COPY . .

EXPOSE 6767

ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["sh", "-c", "xvfb-run --auto-servernum --server-args='-screen 0 1280x720x24' node Turnstile_Solver.js"]
