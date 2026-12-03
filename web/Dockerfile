# syntax=docker/dockerfile:1
# Mock API server (json-server) for Render.com
# Build context: the `web` folder

FROM node:24-alpine

WORKDIR /app

ENV NODE_ENV=production

# Install only json-server (not the whole frontend toolchain).
# The npm cache mount speeds up rebuilds; this layer is also cached by Docker
# as long as the version below doesn't change.
RUN --mount=type=cache,target=/root/.npm \
    npm install -g json-server@0.17.4

# Copy data last so editing db.json doesn't invalidate the install layer
COPY mock/db.json ./mock/db.json

# Render injects PORT (default 10000); fall back to 3001 locally
ENV PORT=3001
EXPOSE 3001

CMD ["sh", "-c", "json-server --watch mock/db.json --host 0.0.0.0 --port ${PORT}"]
