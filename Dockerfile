FROM node:22.23-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json ./

RUN npm install --package-lock-only --no-audit --no-fund \
 && npm ci --no-audit --no-fund

COPY . .

RUN npm run build

FROM nginx:1.27-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production

COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
