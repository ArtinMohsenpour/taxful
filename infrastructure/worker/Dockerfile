# Background document worker for a self-hosted worker server.
# Build from the repository root:
#   docker build -f infrastructure/worker/Dockerfile .
# Dockerfile.dockerignore (next to this file) allow-lists the build context so
# local .env files and private documents never enter the image.
FROM node:26-bookworm-slim@sha256:5df79989ed685e09f0a98019db4cebfb22fb9df1a53c0161664a011f7ff6b0f1

ENV NODE_ENV=production \
    NODE_OPTIONS=--no-deprecation \
    PNPM_HOME=/usr/local/share/pnpm \
    PATH=/usr/local/share/pnpm:$PATH

# Same pnpm version as package.json#packageManager (Node 26 has no corepack).
RUN npm install --global --no-fund --no-audit pnpm@11.28.11

WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY patches ./patches
# tsx and the TypeScript sources run directly, so development dependencies stay.
RUN pnpm install --frozen-lockfile --prod=false && pnpm store prune

COPY tsconfig.json ./
COPY src ./src
COPY scripts ./scripts

USER node
CMD ["pnpm", "documents:worker"]
