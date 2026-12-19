# syntax=docker/dockerfile:1
# ============================================================
# Melaj — all-in-one image (web app + optional worker command)
# Build:  docker build -t melaj .
# Run:    docker run -p 3000:3000 -v melaj-data:/app/apps/web/data melaj
# ============================================================
FROM node:20-slim AS build
WORKDIR /repo

# workspace manifests first → layer-cached installs
COPY package.json package-lock.json* ./
COPY apps/web/package.json apps/web/
COPY packages/db/package.json packages/db/
COPY packages/engines/package.json packages/engines/
COPY services/worker/package.json services/worker/
RUN npm install --no-audit --no-fund

COPY . .
RUN npm run build

# ---- runtime ------------------------------------------------
FROM node:20-slim
WORKDIR /repo
ENV NODE_ENV=production
COPY --from=build /repo ./

# keep sqlite + uploaded logos across container restarts
VOLUME ["/repo/apps/web/data", "/repo/apps/web/public/uploads"]

EXPOSE 3000
# web by default; use: docker compose run worker npm run worker
CMD ["npm", "run", "start"]
