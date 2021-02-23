FROM node:20.13.1-slim

ENTRYPOINT []

RUN apt-get update && apt-get install -y --no-install-recommends \
    git \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /testbed/LatticeSync

COPY . .

RUN npm ci --ignore-scripts

RUN npx tsc --noEmit || true