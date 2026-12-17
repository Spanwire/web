# The web image, ghcr.io/spanwire/web (#316; Spanwire ADR 0073): the UI's built files (vite build) behind Caddy, which also sends the hub's paths to the hub (Caddyfile).
# It replaces the pages' Next.js server and the proxy in front of both. The Node major moves here and in .nvmrc together.
FROM node:26-trixie-slim AS build
WORKDIR /app
COPY package.json package-lock.json .npmrc* ./
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build

FROM caddy:2
# The package page names its source repository from this label.
LABEL org.opencontainers.image.source="https://github.com/Spanwire/web"
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv
EXPOSE 3000
