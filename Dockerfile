FROM node:24-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*

FROM base AS build
WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY apps/api/prisma.config.ts apps/api/
COPY apps/api/prisma/ apps/api/prisma/
RUN npm ci

COPY apps/ apps/
COPY scripts/serve.ts scripts/check-public-health.ts scripts/
RUN npm run build && npm prune --omit=dev

FROM base
WORKDIR /app
ENV NODE_ENV=production

COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules/ node_modules/
COPY --from=build /app/apps/api/package.json apps/api/
COPY --from=build /app/apps/api/build/ apps/api/build/
COPY --from=build /app/apps/api/prisma.config.ts apps/api/
COPY --from=build /app/apps/api/prisma/ apps/api/prisma/
COPY --from=build /app/apps/web/package.json /app/apps/web/server.ts apps/web/
COPY --from=build /app/apps/web/build/ apps/web/build/
COPY --from=build /app/scripts/serve.ts /app/scripts/check-public-health.ts scripts/

USER node
CMD ["node", "scripts/serve.ts", "--production"]
