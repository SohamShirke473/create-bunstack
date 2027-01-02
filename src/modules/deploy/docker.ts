import type { ProjectContext } from "../../core/context.ts";
import type { ScaffoldModule } from "../../core/types.ts";

function getWebBuildArgs(ctx: ProjectContext): string[] {
  const isVite = ctx.config.bundler === "vite";
  const args = [isVite ? "VITE_API_URL" : "BUN_PUBLIC_API_URL"];

  if (ctx.config.auth === "clerk") {
    args.push(isVite ? "VITE_CLERK_PUBLISHABLE_KEY" : "BUN_PUBLIC_CLERK_PUBLISHABLE_KEY");
  }

  return args;
}

function formatComposeWebBuildArgs(ctx: ProjectContext): string {
  return getWebBuildArgs(ctx)
    .map((key) => `        ${key}: \${${key}:-}`)
    .join("\n");
}

function buildWebDockerfile(ctx: ProjectContext): string {
  const buildArgsBlock = getWebBuildArgs(ctx)
    .map((key) => `ARG ${key}=""\nENV ${key}=$${key}`)
    .join("\n");

  return `FROM oven/bun:1-slim AS pruner
WORKDIR /app
COPY . .
RUN bunx turbo@2 prune @workspace/web --docker

FROM oven/bun:1-slim AS builder
WORKDIR /app
COPY --from=pruner /app/out/json/ .
COPY --from=pruner /app/out/bun.lock ./bun.lock
RUN bun install
COPY --from=pruner /app/out/full/ .
${buildArgsBlock}
RUN bunx turbo@2 run build --filter=@workspace/web

FROM nginx:1.27-alpine AS runner
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/apps/web/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
`;
}

function buildDockerCompose(ctx: ProjectContext): string {
  const { database, projectName } = ctx.config;
  const dbName = projectName.replaceAll("-", "_");
  const webBuildArgs = formatComposeWebBuildArgs(ctx);

  if (database === "postgresql") {
    return `services:
  db:
    image: postgres:17-alpine
    restart: unless-stopped
    environment:
      POSTGRES_USER: \${POSTGRES_USER:-postgres}
      POSTGRES_PASSWORD: \${POSTGRES_PASSWORD:-postgres}
      POSTGRES_DB: \${POSTGRES_DB:-${dbName}}
    ports:
      - "5432:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U \${POSTGRES_USER:-postgres} -d \${POSTGRES_DB:-${dbName}}"]
      interval: 5s
      timeout: 5s
      retries: 10

  api:
    build:
      context: .
      dockerfile: apps/api/Dockerfile
    restart: unless-stopped
    env_file:
      - path: .env
        required: false
    environment:
      NODE_ENV: production
      PORT: "3001"
      CORS_ORIGIN: \${CORS_ORIGIN:-http://localhost:3000}
      DATABASE_URL: postgres://\${POSTGRES_USER:-postgres}:\${POSTGRES_PASSWORD:-postgres}@db:5432/\${POSTGRES_DB:-${dbName}}
    ports:
      - "3001:3001"
    depends_on:
      db:
        condition: service_healthy

  web:
    build:
      context: .
      dockerfile: apps/web/Dockerfile
      args:
${webBuildArgs}
    restart: unless-stopped
    ports:
      - "3000:80"
    depends_on:
      - api

volumes:
  postgres_data:
`;
  }

  if (database === "mongodb") {
    return `services:
  db:
    image: mongo:8
    restart: unless-stopped
    ports:
      - "27017:27017"
    volumes:
      - mongo_data:/data/db
    healthcheck:
      test: ["CMD", "mongosh", "--quiet", "--eval", "db.adminCommand('ping').ok"]
      interval: 5s
      timeout: 5s
      retries: 10

  api:
    build:
      context: .
      dockerfile: apps/api/Dockerfile
    restart: unless-stopped
    env_file:
      - path: .env
        required: false
    environment:
      NODE_ENV: production
      PORT: "3001"
      CORS_ORIGIN: \${CORS_ORIGIN:-http://localhost:3000}
      DATABASE_URL: mongodb://db:27017/${dbName}
    ports:
      - "3001:3001"
    depends_on:
      db:
        condition: service_healthy

  web:
    build:
      context: .
      dockerfile: apps/web/Dockerfile
      args:
${webBuildArgs}
    restart: unless-stopped
    ports:
      - "3000:80"
    depends_on:
      - api

volumes:
  mongo_data:
`;
  }

  if (database === "sqlite") {
    return `services:
  api:
    build:
      context: .
      dockerfile: apps/api/Dockerfile
    restart: unless-stopped
    env_file:
      - path: .env
        required: false
    environment:
      NODE_ENV: production
      PORT: "3001"
      CORS_ORIGIN: \${CORS_ORIGIN:-http://localhost:3000}
      DATABASE_URL: /app/data/app.db
    ports:
      - "3001:3001"
    volumes:
      - sqlite_data:/app/data

  web:
    build:
      context: .
      dockerfile: apps/web/Dockerfile
      args:
${webBuildArgs}
    restart: unless-stopped
    ports:
      - "3000:80"
    depends_on:
      - api

volumes:
  sqlite_data:
`;
  }

  return `services:
  api:
    build:
      context: .
      dockerfile: apps/api/Dockerfile
    restart: unless-stopped
    env_file:
      - path: .env
        required: false
    environment:
      NODE_ENV: production
      PORT: "3001"
      CORS_ORIGIN: \${CORS_ORIGIN:-http://localhost:3000}
    ports:
      - "3001:3001"

  web:
    build:
      context: .
      dockerfile: apps/web/Dockerfile
      args:
${webBuildArgs}
    restart: unless-stopped
    ports:
      - "3000:80"
    depends_on:
      - api
`;
}

export const dockerDeployModule: ScaffoldModule = {
  id: "deploy-docker",
  name: "Deployment (Docker + Docker Compose)",
  phase: "deploy",
  when: (c) => c.deploy.includes("docker"),
  apply(ctx) {
    ctx.writeFile(
      ".dockerignore",
      `node_modules
dist
.turbo
.git
.env
.env.*
!.env.example
*.log
.DS_Store
`,
    );

    const sqliteDataDirStep =
      ctx.config.database === "sqlite"
        ? "\nRUN mkdir -p /app/data && chown -R bun:bun /app/data\n"
        : "\n";

    ctx.writeFile(
      "apps/api/Dockerfile",
      `FROM oven/bun:1-slim AS pruner
WORKDIR /app
COPY . .
RUN bunx turbo@2 prune @workspace/api --docker

FROM oven/bun:1-slim AS installer
WORKDIR /app
COPY --from=pruner /app/out/json/ .
COPY --from=pruner /app/out/bun.lock ./bun.lock
RUN bun install
COPY --from=pruner /app/out/full/ .
RUN bunx turbo@2 run build --filter=@workspace/api

FROM oven/bun:1-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3001

COPY --from=installer --chown=bun:bun /app/apps/api/dist ./apps/api/dist
${sqliteDataDirStep}USER bun
EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \\
  CMD bun -e "const r = await fetch('http://localhost:3001/api/health'); if (!r.ok) process.exit(1);"

CMD ["bun", "run", "apps/api/dist/index.js"]
`,
    );

    ctx.writeFile(
      "apps/web/nginx.conf",
      `server {
    listen 80;
    server_name _;
    root /usr/share/nginx/html;
    index index.html;

    location /api/ {
        proxy_pass http://api:3001;
        proxy_http_version 1.1;
        proxy_set_header Host $http_host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
`,
    );

    ctx.writeFile("apps/web/Dockerfile", buildWebDockerfile(ctx));

    ctx.writeFile("docker-compose.yml", buildDockerCompose(ctx));

    ctx.addScript("", "docker:up", "docker compose up --build");
    ctx.addScript("", "docker:down", "docker compose down");

    if (ctx.config.database === "postgresql" || ctx.config.database === "mongodb") {
      ctx.addScript("", "db:up", "docker compose up -d db");
      ctx.addNextStep("bun run db:up (starts local database container)");
    }
  },
};
