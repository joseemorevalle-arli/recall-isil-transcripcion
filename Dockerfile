# Imagen oficial de Playwright: trae Node, Chromium y las bibliotecas del sistema que Chromium necesita.
# La versión tiene que ser la misma que la de "playwright" en package.json (1.66.0).
FROM mcr.microsoft.com/playwright:v1.66.0-noble

WORKDIR /app
ENV NODE_ENV=production

# Primero las dependencias (se reutilizan entre despliegues si package.json no cambia)
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY src ./src

# Usuario sin privilegios que viene en la imagen
USER pwuser

# Render indica el puerto en la variable PORT (10000 por defecto)
EXPOSE 10000
CMD ["node", "src/index.js"]
