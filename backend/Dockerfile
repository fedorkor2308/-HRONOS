FROM node:24-alpine

ENV NODE_ENV=production

WORKDIR /app

# deps first, so this layer stays cached when only code changes
COPY package*.json ./
RUN npm ci --omit=dev

COPY server.js ./
COPY src ./src

# don't run as root
USER node

EXPOSE 3000

# env vars come from docker compose
CMD ["node", "server.js"]