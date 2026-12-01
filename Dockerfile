FROM node:22-alpine AS base

WORKDIR /app

# Apply latest Alpine security patches
RUN apk update && apk upgrade --no-cache

# Install production dependencies only
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Copy application source
COPY backend ./backend
COPY frontend ./frontend
COPY database/migrations ./database/migrations
COPY data ./data
COPY scripts ./scripts

# Create runtime directories owned by non-root user
RUN mkdir -p /app/logs /app/backups /app/reports /app/database \
    && chown -R node:node /app

USER node

ENV NODE_ENV=production
ENV PORT=5000

EXPOSE 5000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD node -e "fetch('http://localhost:5000/api/health').then((r)=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "backend/server.js"]
