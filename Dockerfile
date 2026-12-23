FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8080
ENV PUBLIC_DIR=/app/web
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev
COPY server/server.js ./
COPY web ./web
USER node
EXPOSE 8080
CMD ["node", "server.js"]
