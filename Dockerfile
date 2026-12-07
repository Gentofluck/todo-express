FROM node:22-bookworm-slim
WORKDIR /app
RUN chown node:node /app

COPY --chown=node:node package.json package-lock.json ./
USER node
RUN npm ci --omit=dev --no-audit --no-fund

COPY --chown=node:node server.js ./
COPY --chown=node:node public ./public

CMD ["node", "server.js"]
