FROM node:20-alpine AS base
WORKDIR /app
RUN apk add --no-cache python3 make g++ && mkdir -p logs uploads

COPY package*.json ./
RUN npm ci --only=production && npm cache clean --force

COPY src ./src

RUN addgroup -S appgroup && adduser -S appuser -G appgroup
RUN chown -R appuser:appgroup /app
USER appuser

EXPOSE 5000
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s \
  CMD wget -qO- http://localhost:5000/api/health || exit 1

CMD ["node", "src/server.js"]
