FROM node:22-slim
WORKDIR /app
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY server/package.json server/
COPY client/package.json client/
RUN npm ci
COPY . .
RUN npm run build
ENV NODE_ENV=production PORT=3000 DATA_DIR=/data/worlds CLIENT_DIST=/app/client/dist
VOLUME /data
EXPOSE 3000
WORKDIR /app/server
CMD ["npx", "tsx", "src/index.ts"]
