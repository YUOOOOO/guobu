FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY frontend/package*.json ./frontend/
RUN npm --prefix frontend ci --no-audit --no-fund
COPY mobile/package*.json ./mobile/
RUN npm --prefix mobile ci --no-audit --no-fund
COPY frontend/ ./frontend/
RUN npm --prefix frontend run build
COPY mobile/ ./mobile/
RUN npm --prefix mobile run build

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production \
    DELIVERY_WEB_BIND=0.0.0.0 \
    DELIVERY_DATA=/var/lib/guobu
RUN install -d -m 0700 -o node -g node /var/lib/guobu
COPY start-server.cjs LICENSE-*.txt ./
COPY backend/ ./backend/
COPY frontend/package.json frontend/serve.js ./frontend/
COPY mobile/package.json mobile/serve.js ./mobile/
COPY --from=build /app/frontend/dist/ ./frontend/dist/
COPY --from=build /app/mobile/dist/ ./mobile/dist/
USER node
VOLUME ["/var/lib/guobu"]
EXPOSE 3620 3622
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD ["node", "-e", "fetch('http://127.0.0.1:3621/api/state').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node", "start-server.cjs"]
