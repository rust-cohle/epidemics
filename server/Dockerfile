# Build stage
FROM node:22-alpine AS build

WORKDIR /app
# Copy root workspace files
COPY package.json tsconfig.base.json ./
# Copy engine
COPY engine/package.json engine/tsconfig.json ./engine/
COPY engine/src ./engine/src
# Copy server
COPY server/package.json server/tsconfig.json ./server/
COPY server/src ./server/src
COPY server/python ./server/python
COPY server/resources ./server/resources

# Install all workspace dependencies
RUN npm install --include-workspace-root=false

# Build engine first, then server
RUN npm run build --workspace=@epidemics/engine
RUN npm run build --workspace=@epidemics/server

# Production stage
FROM python:3.12-alpine AS production

WORKDIR /app

# Install Node.js and uv
RUN apk add --no-cache nodejs npm curl
RUN curl -LsSf https://astral.sh/uv/install.sh | sh
ENV PATH="/root/.local/bin:$PATH"

# Install Python dependencies with uv
COPY server/python/pyproject.toml ./server/python/pyproject.toml
RUN cd server/python && uv sync --no-dev

# Copy built artifacts and production dependencies
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/engine/dist ./engine/dist
COPY --from=build /app/engine/package.json ./engine/package.json
COPY --from=build /app/server/dist ./server/dist
COPY --from=build /app/server/package.json ./server/package.json
COPY --from=build /app/server/python ./server/python
COPY --from=build /app/server/resources ./server/resources
COPY server/.env.example ./server/.env

ENV NODE_ENV=production
ENV PYTHON_BIN=uv
ENV PYTHON_BIN_ARGS="run python"
ENV PY_SCRIPTS_ROOT=/app/server/python
ENV STORAGE_LOCATION=/app/server/resources/storage

WORKDIR /app/server
EXPOSE 3333 3334

CMD ["node", "dist/index.js"]
