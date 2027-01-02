export const CATALOG = {
  turbo: "^2.11.18",
  typescript: "^7.1.2",
  "@types/bun": "^1.5.0",
  zod: "^4.6.7",
  hono: "^5.0.6",
  "@hono/zod-validator": "^0.9.3",
  elysia: "^1.4.34",
  "@elysiajs/cors": "^1.4.3",
  "drizzle-orm": "^0.45.4",
  "drizzle-kit": "^0.31.11",
  "@libsql/client": "^0.18.0",
  postgres: "^4.4.0",
  mongoose: "^9.13.7",
  react: "^19.3.1",
  "react-dom": "^19.3.1",
  "@types/react": "^19.3.4",
  "@types/react-dom": "^19.3.0",
  vite: "^8.4.6",
  "@vitejs/plugin-react": "^6.4.0",
  tailwindcss: "^4.3.5",
  "@tailwindcss/vite": "^4.3.5",
  "tw-animate-css": "^1.5.0",
  "bun-plugin-tailwind": "^0.1.2",
  "@tanstack/react-router": "^1.172.1",
  "@tanstack/router-plugin": "^1.170.3",
  "@tanstack/router-cli": "^1.168.4",
  "@tanstack/react-router-devtools": "^1.167.7",
  "react-router": "^8.5.5",
  "@tanstack/react-query": "^5.109.0",
  "@elysiajs/eden": "^1.4.9",
  shadcn: "^4.24.1",
  "@base-ui/react": "^1.10.0",
  "class-variance-authority": "^0.7.1",
  clsx: "^2.1.1",
  "tailwind-merge": "^3.7.3",
  "lucide-react": "^1.96.0",
  "better-auth": "^1.7.32",
  "@clerk/react": "^6.22.4",
  "@clerk/backend": "^3.41.0",
  "@biomejs/biome": "^2.6.12",
  oxlint: "^1.100.0",
  oxfmt: "^0.85.0",
  eslint: "^10.17.0",
  "@eslint/js": "^10.0.1",
  "typescript-eslint": "^8.79.0",
  "eslint-plugin-react-hooks": "^7.1.1",
  globals: "^17.15.1",
  prettier: "^3.10.3",
} as const;

export type CatalogPackage = keyof typeof CATALOG;

export function getCatalogVersion(pkg: CatalogPackage): string {
  return CATALOG[pkg];
}

export function resolveVersion(pkg: string, explicitVersion?: string): string {
  if (explicitVersion !== undefined && explicitVersion.length > 0) {
    return explicitVersion;
  }
  if (Object.hasOwn(CATALOG, pkg)) {
    return CATALOG[pkg as CatalogPackage];
  }
  throw new Error(
    `No version found in catalog for package "${pkg}". Pass an explicit version or add it to CATALOG.`,
  );
}
