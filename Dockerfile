FROM node:22-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY server.js db.js openapi.json ./

EXPOSE 3000

CMD ["node", "server.js"]
