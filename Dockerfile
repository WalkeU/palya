# --- Stage 1: build client (React + Vite) ---
FROM node:20-alpine AS client-build
WORKDIR /app/client
COPY client/package*.json ./
RUN npm ci
COPY client/ ./
RUN npm run build

# --- Stage 2: build server (TypeScript) ---
FROM node:20-alpine AS server-build
WORKDIR /app/server
COPY server/package*.json ./
RUN npm ci
COPY server/ ./
RUN npm run build

# --- Stage 3: production runtime ---
FROM node:20-alpine AS runtime
WORKDIR /app

ENV NODE_ENV=production

COPY server/package*.json ./server/
# npm is only needed for the install; drop it (and its bundled deps, e.g. tar) from the runtime image
RUN cd server && npm ci --omit=dev && npm cache clean --force \
    && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx

COPY --from=server-build /app/server/dist ./server/dist
COPY --from=client-build /app/client-dist ./client-dist
COPY CHANGELOG.md ./CHANGELOG.md

RUN mkdir -p /app/data

# Runs as root inside the container. A non-root user is nicer in theory,
# but /app/data is normally a host bind mount (see docker-compose.yml),
# and host environments vary too much in how they let a container user
# write into a bind-mounted folder (ownership, SELinux, userns-remap,
# network filesystems, ...) - it repeatedly broke SQLite's ability to
# open its file across different hosts. Root-in-container is still
# isolated by Docker itself, which is the actual security boundary here.
VOLUME ["/app/data"]

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server/dist/index.js"]
