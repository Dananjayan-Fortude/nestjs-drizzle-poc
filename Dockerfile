# syntax=docker/dockerfile:1.7
# ── Build stage ──────────────────────────────────────────────────────────────
FROM node:24-alpine AS build

WORKDIR /usr/src/app

# Copy manifests + lockfile first so the npm-ci layer is cached on
# source-only changes.
COPY package.json package-lock.json .npmrc ./

# `NPM_TOKEN` is provided as a BuildKit secret (not baked into a layer).
# Build with: `DOCKER_BUILDKIT=1 docker build --secret id=npmrc_token,env=NPM_TOKEN .`
# The .npmrc references `${NPM_TOKEN}` which npm reads from the env during
# install; the secret never enters the image filesystem.
RUN --mount=type=secret,id=npmrc_token,target=/root/.npmrc npm ci

# Copy the rest of the build context (filtered by .dockerignore).
COPY . .

RUN npm run build

# ── Production stage ─────────────────────────────────────────────────────────
FROM node:24-alpine AS prod

LABEL org.opencontainers.image.authors="Krishantha Dinesh <KrishanthaD@brandix.com>" \
      org.opencontainers.image.source="https://github.com/brandix-ict/brandix-microservice-template-rest-nestjs" \
      org.opencontainers.image.description="NestJS REST microservice template for Brandix RAPID platform"

WORKDIR /usr/src/app
ENV NODE_ENV=production \
    NODE_OPTIONS=--max_old_space_size=4000

# Install production-only dependencies. Same BuildKit secret pattern keeps
# NPM_TOKEN out of any layer.
COPY package.json package-lock.json .npmrc ./
RUN --mount=type=secret,id=npmrc_token,target=/root/.npmrc \
    npm ci --omit=dev \
    && rm -f .npmrc

# Compiled application (only artefact carried over from build stage).
# `--chown` sets ownership inline so we don't need a follow-up `chown -R`.
COPY --from=build --chown=node:node /usr/src/app/dist ./dist

# Document the runtime port. The actual port comes from the configuration
# service at boot (`service.port`). Default 3080 matches the value published
# in this template's configurations. Override with `--build-arg SERVICE_PORT=...`
# if your service listens elsewhere.
ARG SERVICE_PORT=3080
ENV SERVICE_PORT=${SERVICE_PORT}
EXPOSE ${SERVICE_PORT}

# Container-level liveness. Hits the /health endpoint provided by
# rapid-core's HealthController. Kubernetes deployments should also define
# their own livenessProbe / readinessProbe in the Pod spec - this HEALTHCHECK
# is a backstop for docker-compose / standalone runs.
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD wget -qO- http://127.0.0.1:${SERVICE_PORT}/health || exit 1

USER node

CMD ["node", "dist/main"]
