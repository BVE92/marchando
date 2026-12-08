FROM node:24-alpine AS build

WORKDIR /app
RUN corepack enable

COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .
RUN pnpm build

FROM nginx:1.29-alpine AS web

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1

FROM node:24-alpine AS api

WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile --prod
# Node 24 runs the TypeScript sources directly (type stripping); the API shares the domain
# reducer with the browser, so it ships the same files the client was built from.
COPY server ./server
COPY src/domain ./src/domain
COPY src/types ./src/types
ENV NODE_ENV=production

EXPOSE 3001
HEALTHCHECK --interval=20s --timeout=4s --start-period=15s --retries=5 \
  CMD wget -qO- http://127.0.0.1:3001/api/health >/dev/null || exit 1

CMD ["node", "server/index.ts"]
