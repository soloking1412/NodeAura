FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
COPY turbo.json ./
COPY packages/shared ./packages/shared
COPY apps/gateway ./apps/gateway
RUN npm install
RUN npm run build --workspace=packages/shared
RUN npm run build --workspace=apps/gateway

FROM node:20-alpine
WORKDIR /app
COPY --from=builder /app/apps/gateway/dist ./dist
COPY --from=builder /app/apps/gateway/package.json ./
COPY --from=builder /app/packages/shared/dist ./node_modules/@nodeaura/shared/dist
RUN npm install --production
EXPOSE 3001
CMD ["node", "dist/index.js"]
