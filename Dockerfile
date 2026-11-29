# Container image for hosts that build from a Dockerfile (Railway, Fly.io, Koyeb).
#
#   docker build -t thumela .
#   docker run --env-file .env -p 8080:8080 -e PORT=8080 thumela

FROM node:20-alpine

WORKDIR /app

# Install dependencies first so this layer is cached between code changes.
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .

ENV NODE_ENV=production

# Long polling needs no inbound port, but web hosts expect one to be open.
# src/health.ts only listens when PORT is set.
EXPOSE 8080

CMD ["npm", "start"]
