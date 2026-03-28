FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
COPY turbo.json ./
COPY packages/shared ./packages/shared
COPY apps/gateway/src ./apps/gateway/src
COPY apps/gateway/package.json ./apps/gateway/
COPY apps/api ./apps/api
RUN npm install
RUN npm run build --workspace=packages/shared
RUN npm run build --workspace=apps/gateway
RUN npm run build --workspace=apps/api

FROM node:20-alpine
WORKDIR /app
COPY --from=builder /app/apps/api/dist ./dist
COPY --from=builder /app/apps/api/package.json ./
RUN npm install --production
EXPOSE 3002
CMD ["node", "dist/index.js"]
