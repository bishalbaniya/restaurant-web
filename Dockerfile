FROM oven/bun:1.3.14-debian AS build
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY index.html tsconfig.json vite.config.ts ./
COPY src/ src/
ARG VITE_API_ORIGIN
ARG VITE_API_VERSION=2
ENV VITE_API_ORIGIN=${VITE_API_ORIGIN}
RUN bun run check && bunx --bun vite build
FROM nginx:1.28-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/ /usr/share/nginx/html/
