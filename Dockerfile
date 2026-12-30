# Builds BearTools for Fly.io. See docs/deployment.md.
# Debian-based image (not Alpine): the libSQL database driver ships a glibc binary.
FROM node:22-slim AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci

FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM base AS run
ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
# Gives memory back after large requests. Without it, many at once can use up the machine's 512 MB.
ENV MALLOC_ARENA_MAX=2
# The standalone output holds the server and only the node_modules it needs.
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
# Migrations are applied when the server starts (src/instrumentation.ts).
COPY --from=build /app/drizzle ./drizzle
# Runs as root because Fly mounts the /data volume owned by root.
EXPOSE 3000
CMD ["node", "server.js"]
