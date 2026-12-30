FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8080
COPY package.json ./
COPY server/package.json server/package-lock.json ./server/
RUN npm ci --omit=dev --prefix server
COPY server/*.js ./server/
COPY server/backroom ./server/backroom
COPY server/people ./server/people
COPY web ./web
USER node
EXPOSE 8080
CMD ["node", "server/server.js"]
