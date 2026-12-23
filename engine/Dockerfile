# Build engine
FROM node:22-alpine AS engine-build

WORKDIR /app
COPY package.json tsconfig.base.json ./
COPY engine/package.json engine/tsconfig.json ./engine/
COPY engine/src ./engine/src
RUN npm install --workspace=@epidemics/engine --include-workspace-root=false
RUN npm run build --workspace=@epidemics/engine

# Final engine image (for copying dist to other images)
FROM node:22-alpine AS engine
WORKDIR /app/engine
COPY --from=engine-build /app/engine/dist ./dist
COPY --from=engine-build /app/engine/package.json ./package.json
