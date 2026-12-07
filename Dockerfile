FROM node:22-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY server.js db.js supabase.js openapi.json ./
COPY middleware ./middleware

EXPOSE 3000

CMD ["node", "server.js"]
