FROM node:24-bookworm-slim AS build
WORKDIR /app

COPY package.json package-lock.json .npmrc ./
RUN npm ci

COPY index.html vite.config.mjs tsconfig.server.json ./
COPY .openai ./.openai
COPY scripts/prepare-sites-build.mjs ./scripts/prepare-sites-build.mjs
COPY server ./server
COPY src ./src
COPY worker ./worker

RUN npm run build && npm prune --omit=dev

FROM node:24-bookworm-slim AS runtime
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=4175 \
    AILEARNER_DATA_DIR=/var/lib/ailearner
WORKDIR /app

RUN apt-get update \
  && apt-get install -y --no-install-recommends \
       libreoffice-writer \
       libreoffice-impress \
       fonts-noto-cjk \
       fonts-liberation \
       ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && install -d -m 0700 -o node -g node /var/lib/ailearner

COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/server ./server
COPY --from=build /app/src ./src
COPY --from=build /app/dist/client ./dist/client
COPY db ./db

USER node
EXPOSE 4175

HEALTHCHECK --interval=15s --timeout=4s --start-period=20s --retries=5 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:4175/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]

CMD ["node", "server/start.ts"]
