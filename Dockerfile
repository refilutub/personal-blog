# ---- Build ----
FROM node:24-bookworm-slim AS build
WORKDIR /app

# Install first, so this step is only repeated when the dependencies change.
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .
# Collects only the files the server needs into .next/standalone, see next.config.ts.
ENV BUILD_STANDALONE=1
RUN npm run build


# ---- Run ----
# Must be the same system as the build, because the image library (sharp) is compiled for it.
FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
# Docker sets HOSTNAME to the container id, and the server would listen only there.
ENV HOSTNAME=0.0.0.0
# Stories and photos are not part of the image; mount their folder here.
ENV CONTENT_DIR=/data/content

# Owned by node, so the server can write resized images to .next/cache.
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build --chown=node:node /app/data ./data

USER node
EXPOSE 3000
CMD ["node", "server.js"]
