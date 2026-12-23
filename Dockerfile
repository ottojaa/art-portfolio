# Three stages: dependencies, the build (also the image the command-line tools run in), and the slim server.
FROM node:24-alpine AS base
RUN corepack enable
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

# The `migrate` service in the compose files uses this stage for `pnpm db:migrate`, `pnpm user:create` and the rest.
FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN pnpm build
ENV STORAGE_DIR=/data/storage

FROM base AS runner
ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    STORAGE_DIR=/data/storage
# The image's own `node` user (uid 1000): on most servers that is also the first ordinary user, so a storage folder on
# the host needs no special ownership.
RUN mkdir -p /data/storage && chown node:node /data/storage
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
COPY --from=builder --chown=node:node /app/public ./public
USER node
EXPOSE 3000
CMD ["node", "server.js"]
