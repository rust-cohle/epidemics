# Build stage
FROM node:22-alpine AS build

WORKDIR /app
# Copy root workspace files
COPY package.json tsconfig.base.json ./
# Copy engine
COPY engine/package.json engine/tsconfig.json ./engine/
COPY engine/src ./engine/src
# Copy UI
COPY ui/package.json ui/angular.json ui/tsconfig.json ui/tsconfig.app.json ./ui/
COPY ui/src ./ui/src
COPY ui/public ./ui/public

# Install all workspace dependencies
RUN npm install --include-workspace-root=false

# Build engine first, then UI
RUN npm run build --workspace=@epidemics/engine
RUN npm run build --workspace=@epidemics/ui -- --configuration production

# Production stage — nginx
FROM nginx:alpine AS production

WORKDIR /usr/share/nginx/html
RUN rm /etc/nginx/conf.d/default.conf
COPY ui/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/ui/dist/epidemics/browser .

EXPOSE 80
