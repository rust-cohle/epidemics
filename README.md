# Epidemics

Physics-based epidemics simulation — monorepo with engine, server, and UI.

## Project Structure

```
epidemics/
├── engine/          # @epidemics/engine — Pure TS physics/math library
├── server/          # @epidemics/server — Express + Socket.io + Python
├── ui/              # @epidemics/ui — Angular 22 SPA
├── package.json     # Root workspace configuration
├── tsconfig.base.json
├── docker-compose.yml
└── .github/workflows/ci.yml
```

## Prerequisites

- Node.js >= 22
- npm >= 10
- [uv](https://docs.astral.sh/uv/) (for Python dependency management)

## Getting Started

```bash
# Install all dependencies
npm install

# Install Python dependencies (one-time)
cd server/python && uv sync && cd ../..

# Build all packages
npm run build

# Start server (production)
npm run server:start

# Start server (development with hot reload)
npm run server:dev

# Start UI dev server
npm run ui:serve
```

## Available Scripts

| Command | Description |
|---|---|
| `npm run build` | Build all packages |
| `npm run build:engine` | Build engine only |
| `npm run build:server` | Build server only |
| `npm run build:ui` | Build UI only |
| `npm run server:start` | Start server (production) |
| `npm run server:dev` | Start server (development) |
| `npm run ui:serve` | Start UI dev server |
| `npm run ui:test` | Run UI unit tests (Vitest) |
| `npm run lint` | Lint all packages |
| `npm run clean` | Remove all build artifacts and node_modules |

## Docker

```bash
# Build and start all services
npm run docker:up

# Or manually
docker-compose up --build
```

The UI will be available at `http://localhost:8080` and the server API at `http://localhost:3334`.

## Configuration

Server configuration is done via environment variables. Copy `server/.env.example` to `server/.env` and adjust as needed.

## Testing

- **Unit tests**: Vitest (`npm run ui:test`)
- **E2E tests**: Playwright (`cd ui && npx playwright test`)

## Tech Stack

- **Engine**: TypeScript 6.0, ES2022, Node16 modules
- **Server**: Node.js 22, Express 4, Socket.io 4, RxJS 7, Python via uv (matplotlib)
- **UI**: Angular 22, Angular Material 22 (MDC), RxJS 7, Vitest, Playwright, Bootstrap 5
