FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json ./
COPY server/package.json ./server/
COPY client/package.json ./client/

RUN npm --prefix server install && npm --prefix client install

COPY server ./server
COPY client ./client

RUN npm --prefix client run build && npm --prefix server run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3456
ENV HOST=0.0.0.0
ENV VAULTS_DIR=/app/vaults

COPY --from=builder /app/server/package.json ./server/
COPY --from=builder /app/server/node_modules ./server/node_modules
COPY --from=builder /app/server/dist ./server/dist
COPY --from=builder /app/client/dist ./client/dist

RUN mkdir -p /app/vaults
EXPOSE 3456
VOLUME ["/app/vaults"]

CMD ["node", "server/dist/index.js"]
