# syntax=docker/dockerfile:1

FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000 \
    HOST=0.0.0.0
RUN groupadd --gid 1001 ryadom \
    && useradd --uid 1001 --gid ryadom --home-dir /app --no-create-home --shell /usr/sbin/nologin ryadom \
    && mkdir -p /data \
    && chown ryadom:ryadom /data
COPY --from=build --chown=ryadom:ryadom /app/.output ./.output
COPY --from=build --chown=ryadom:ryadom /app/drizzle ./drizzle
USER ryadom
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(async (r)=>{if(!r.ok)process.exit(1);const body=await r.json();if(body.status!=='ok')process.exit(1)}).catch(()=>process.exit(1))"
CMD ["node", ".output/server/index.mjs"]
