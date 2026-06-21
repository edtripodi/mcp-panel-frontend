# Multi-stage: build con Node, sirve con nginx alpine.

# ---- Stage 1: build ----
FROM node:20-alpine AS build
WORKDIR /app
COPY package.json ./
# --legacy-peer-deps: HeroUI 2.4.24+ declara peer tailwindcss>=4.0.0,
# pero estamos en Tailwind 3.4 (estable). Las versiones 2.4.x de los
# sub-paquetes funcionan con Tailwind 3.4 en runtime — solo el peer
# dep declaration es estricto. Cuando migremos el panel a Tailwind 4,
# se quita la flag.
RUN npm install --no-audit --no-fund --legacy-peer-deps
COPY tsconfig.json vite.config.ts tailwind.config.js postcss.config.js index.html ./
COPY src ./src
RUN npm run build

# ---- Stage 2: serve ----
FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx-internal.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
