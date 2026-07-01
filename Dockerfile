# Multi-stage: build con Node, sirve con nginx alpine.

# ---- Stage 1: build ----
FROM node:20-alpine AS build
WORKDIR /app
COPY package.json ./
# --legacy-peer-deps: se mantiene por compatibilidad con peers estrictos de
# algunos sub-paquetes de HeroUI. El panel ya está en Tailwind 4 (config en CSS
# vía `@import "tailwindcss"`, sin tailwind.config.js).
RUN npm install --no-audit --no-fund --legacy-peer-deps
COPY tsconfig.json vite.config.ts postcss.config.js hero.ts index.html ./
COPY src ./src
COPY public ./public
RUN npm run build

# ---- Stage 2: serve ----
FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx-internal.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
