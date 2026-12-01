FROM --platform=$BUILDPLATFORM node:24-slim AS builder
WORKDIR /app

RUN npm install -g pnpm@10
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile --ignore-scripts

COPY tsconfig.json ./
COPY src ./src
COPY migrations ./migrations
COPY container/ca ./container/ca

RUN pnpm build:node

FROM node:24-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production \
	PORT=8080 \
	HOST=0.0.0.0 \
	DATA_DIR=/data \
	TRUST_PROXY=true

RUN npm install -g pnpm@10
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --prod --frozen-lockfile --ignore-scripts

COPY --from=builder /app/dist/server.mjs ./dist/server.mjs
COPY migrations ./migrations
COPY container/ca ./container/ca

RUN mkdir -p /data && chown -R node:node /app /data

USER node
EXPOSE 8080
VOLUME ["/data"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
	CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8080) + '/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "dist/server.mjs"]
