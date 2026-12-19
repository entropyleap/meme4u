FROM node:24-bookworm-slim AS deps
RUN corepack enable
WORKDIR /app
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

FROM deps AS build
COPY index.html tsconfig.json tsconfig.server.json svelte.config.js vite.config.ts ./
COPY public ./public
COPY src ./src
COPY server ./server
RUN pnpm build

FROM node:24-alpine AS runtime
LABEL org.opencontainers.image.source="https://github.com/entropyleap/meme4u"
WORKDIR /app
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=8789
ENV STATIC_DIR=/app/dist
COPY --from=build /app/dist /app/dist
COPY --from=build /app/dist-server /app/dist-server
RUN chmod -R a+rX /app/dist /app/dist-server
USER node
EXPOSE 8789
CMD ["node", "/app/dist-server/index.js"]
