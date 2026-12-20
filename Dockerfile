FROM node:24-bookworm-slim AS base
WORKDIR /pila/backend
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*

FROM base AS compile
COPY backend/package*.json ./
RUN npm ci --no-audit
COPY backend/ ./
RUN npm run generate && npm run build
WORKDIR /pila/frontend
COPY frontend/package*.json ./
RUN npm ci --no-audit
COPY frontend/ ./
COPY docs/ ../docs/
RUN npm run build

FROM compile AS migrate
WORKDIR /pila/backend
USER node
CMD ["npm", "run", "migrate"]

FROM base AS app
COPY backend/package*.json ./
RUN npm ci --omit=dev --no-audit && npm cache clean --force
COPY --from=compile /pila/backend/build ./build
COPY --from=compile /pila/frontend/dist ../frontend/dist
COPY frontend/live.html frontend/directory.html ../frontend/
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
USER node
EXPOSE 3000
CMD ["node", "build/src/server.js"]
