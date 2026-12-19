FROM node:20-alpine
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npx prisma contract emit

ENV NODE_ENV=production
EXPOSE 4000

CMD ["npm", "run", "start"]