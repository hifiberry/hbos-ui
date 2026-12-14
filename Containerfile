# Development container for hbos-ui.
# Uses the same Node.js version as CI (.github/workflows/ci.yml) and the Debian
# build (debian/Dockerfile), so tooling behaves the same as in the pipeline.

FROM node:22-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund \
    && chown -R node:node /app

USER node

EXPOSE 5173
CMD ["npm", "run", "dev-server-expose"]
