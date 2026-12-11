FROM node:24-bookworm-slim AS deps
RUN corepack enable
WORKDIR /app
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

FROM deps AS build
COPY index.html tsconfig.json svelte.config.js vite.config.ts ./
COPY public ./public
COPY src ./src
RUN pnpm build

FROM caddy:2-alpine AS runtime
COPY infra/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv
RUN chmod -R a+rX /srv /etc/caddy/Caddyfile
USER 1000:1000
EXPOSE 8789
CMD ["caddy", "run", "--config", "/etc/caddy/Caddyfile", "--adapter", "caddyfile"]
