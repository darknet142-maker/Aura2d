# ============================================================================
# DROP (+241) — Multi-Stage Production Dockerfile (Node 22 + FFmpeg + Non-Root)
# ============================================================================
FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app

# FFmpeg pour le transcodage HLS/Opus adaptatif et mesure ITU-R BS.1770-4
RUN apk add --no-cache ffmpeg && \
    addgroup -S drop && adduser -S drop -G drop

ENV NODE_ENV=production
ENV PORT=3000

COPY --from=builder --chown=drop:drop /app/package.json /app/package-lock.json ./
RUN npm ci --omit=dev && npm install --no-save tsx && npm cache clean --force

COPY --from=builder --chown=drop:drop /app/dist ./dist
COPY --from=builder --chown=drop:drop /app/server ./server
COPY --from=builder --chown=drop:drop /app/server.ts ./server.ts
COPY --from=builder --chown=drop:drop /app/src/shared ./src/shared
COPY --from=builder --chown=drop:drop /app/src/services/cloud ./src/services/cloud
COPY --from=builder --chown=drop:drop /app/src/features/economics ./src/features/economics
COPY --from=builder --chown=drop:drop /app/tsconfig.json ./tsconfig.json

RUN mkdir -p /app/data/media && chown -R drop:drop /app/data

USER drop
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1

CMD ["./node_modules/.bin/tsx", "server.ts"]
