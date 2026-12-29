import type { ProjectContext } from "../../../core/context.ts";
import type { ScaffoldModule, WebRouteEntry } from "../../../core/types.ts";
import {
  buildProviderWrappedMain,
  getNavHookParts,
  wrapWithRouterProviders,
  writeSharedWebViews,
} from "./common.ts";

const TSR_CONFIG = {
  $schema: "https://cdn.jsdelivr.net/npm/@tanstack/router-cli/schema.json",
  routesDirectory: "./src/routes",
  generatedRouteTree: "./src/routeTree.gen.ts",
  quoteStyle: "double",
  semicolons: true,
};

function toRouteVarName(fileBasename: string): string {
  const cleaned = fileBasename
    .replace(/[^a-zA-Z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .map((part) => (part.length > 0 ? part.slice(0, 1).toUpperCase() + part.slice(1) : ""))
    .join("");
  return `${cleaned || "Extra"}Route`;
}

function normalizeTanstackPath(routePath: string): string {
  return routePath.startsWith("/") ? routePath : `/${routePath}`;
}

function buildRootRoute(ctx: ProjectContext): string {
  const { imports: navImports, rightItems } = getNavHookParts(ctx);
  const extraRoutes = ctx.getWebRoutes();
  const hasShadcn = ctx.config.shadcn;

  const shadcnNavLinks = extraRoutes
    .filter((r) => Boolean(r.navLabel))
    .map(
      (r) => `              <Link
                to="${normalizeTanstackPath(r.path)}"
                className="text-muted-foreground transition-colors hover:text-foreground"
                activeProps={{ className: "font-medium text-foreground" }}
              >
                ${r.navLabel}
              </Link>`,
    )
    .join("\n");

  const plainNavLinks = extraRoutes
    .filter((r) => Boolean(r.navLabel))
    .map(
      (r) =>
        `            <Link to="${normalizeTanstackPath(r.path)}" activeProps={{ className: "active" }}>\n              ${r.navLabel}\n            </Link>`,
    )
    .join("\n");

  const rightSlot =
    rightItems.length > 0
      ? hasShadcn
        ? `\n          <div className="flex items-center gap-2">\n            ${rightItems.join("\n            ")}\n          </div>`
        : `\n          <div className="header-right">\n            ${rightItems.join("\n            ")}\n          </div>`
      : "";

  const shellJsx = hasShadcn
    ? `    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="sticky top-0 z-10 border-b border-border bg-background/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-4">
          <div className="flex items-center gap-6">
            <Link to="/" className="text-sm font-semibold tracking-tight">
              ${ctx.config.projectName}
            </Link>
            <nav className="flex items-center gap-4 text-sm">
              <Link
                to="/"
                className="text-muted-foreground transition-colors hover:text-foreground"
                activeProps={{ className: "font-medium text-foreground" }}
                activeOptions={{ exact: true }}
              >
                Home
              </Link>
              <Link
                to="/about"
                className="text-muted-foreground transition-colors hover:text-foreground"
                activeProps={{ className: "font-medium text-foreground" }}
              >
                About
              </Link>${shadcnNavLinks ? `\n${shadcnNavLinks}` : ""}
            </nav>
          </div>${rightSlot}
        </div>
      </header>
      <main className="flex-1">
        <Outlet />
      </main>
      <TanStackRouterDevtools position="bottom-right" />
    </div>`
    : `    <div className="app-shell">
      <header className="app-header">
        <div className="header-inner">
          <div className="header-left">
            <Link to="/" className="brand-link">
              ${ctx.config.projectName}
            </Link>
            <nav className="app-nav">
              <Link to="/" activeProps={{ className: "active" }} activeOptions={{ exact: true }}>
                Home
              </Link>
              <Link to="/about" activeProps={{ className: "active" }}>
                About
              </Link>${plainNavLinks ? `\n${plainNavLinks}` : ""}
            </nav>
          </div>${rightSlot}
        </div>
      </header>
      <main className="app-main">
        <Outlet />
      </main>
      <TanStackRouterDevtools position="bottom-right" />
    </div>`;

  const wrapped = wrapWithRouterProviders(ctx, shellJsx, "    ");
  const allExtraImports = [...navImports, ...wrapped.imports];
  const extraImportsBlock = allExtraImports.length > 0 ? `\n${allExtraImports.join("\n")}` : "";

  return `import { Link, Outlet, createRootRoute } from "@tanstack/react-router";
import { TanStackRouterDevtools } from "@tanstack/react-router-devtools";${extraImportsBlock}

export const Route = createRootRoute({
  component: RootComponent,
});

function RootComponent() {
  return (
${wrapped.jsx}
  );
}
`;
}

const INDEX_ROUTE = `import { createFileRoute } from "@tanstack/react-router";
import { HomeView } from "../components/home-view";

export const Route = createFileRoute("/")({
  component: HomeRoute,
});

function HomeRoute() {
  return <HomeView />;
}
`;

const ABOUT_ROUTE = `import { createFileRoute } from "@tanstack/react-router";
import { AboutView } from "../components/about-view";

export const Route = createFileRoute("/about")({
  component: AboutRoute,
});

function AboutRoute() {
  return <AboutView />;
}
`;

function buildExtraRouteFile(route: WebRouteEntry): string {
  const fullPath = normalizeTanstackPath(route.path);
  return `import { createFileRoute } from "@tanstack/react-router";
import { ${route.componentName} } from "${route.importPath}";

export const Route = createFileRoute("${fullPath}")({
  component: ${route.componentName},
});
`;
}

function buildRouteTreeGen(extraRoutes: WebRouteEntry[]): string {
  const entries = [
    { path: "/", fileBasename: "index", varName: "IndexRoute", importName: "IndexRouteImport" },
    {
      path: "/about",
      fileBasename: "about",
      varName: "AboutRoute",
      importName: "AboutRouteImport",
    },
    ...extraRoutes.map((route) => {
      const varName = toRouteVarName(route.fileBasename);
      return {
        path: normalizeTanstackPath(route.path),
        fileBasename: route.fileBasename,
        varName,
        importName: `${varName}Import`,
      };
    }),
  ];

  const importLines = [
    `import { Route as rootRouteImport } from "./routes/__root";`,
    ...[...entries]
      .sort((a, b) => a.fileBasename.localeCompare(b.fileBasename))
      .map((e) => `import { Route as ${e.importName} } from "./routes/${e.fileBasename}";`),
  ];

  const routeDefs = entries
    .map(
      (e) => `const ${e.varName} = ${e.importName}.update({
  id: "${e.path}",
  path: "${e.path}",
  getParentRoute: () => rootRouteImport,
} as any);`,
    )
    .join("\n");

  const fullPathMap = entries.map((e) => `  "${e.path}": typeof ${e.varName};`).join("\n");
  const fullPathsUnion = entries.map((e) => `"${e.path}"`).join(" | ");
  const idsUnion = [`"__root__"`, ...entries.map((e) => `"${e.path}"`)].join(" | ");
  const childrenFields = entries.map((e) => `  ${e.varName}: typeof ${e.varName};`).join("\n");
  const childrenValues = entries.map((e) => `  ${e.varName}: ${e.varName},`).join("\n");
  const fileRoutesByPath = entries
    .map(
      (e) => `    "${e.path}": {
      id: "${e.path}";
      path: "${e.path}";
      fullPath: "${e.path}";
      preLoaderRoute: typeof ${e.importName};
      parentRoute: typeof rootRouteImport;
    };`,
    )
    .join("\n");

  return `/* eslint-disable */

// @ts-nocheck

// noinspection JSUnusedGlobalSymbols

// This file was automatically generated by TanStack Router.
// You should NOT make any changes in this file as it will be overwritten.
// Additionally, you should also exclude this file from your linter and/or formatter to prevent it from being checked or modified.

${importLines.join("\n")}

${routeDefs}

export interface FileRoutesByFullPath {
${fullPathMap}
}
export interface FileRoutesByTo {
${fullPathMap}
}
export interface FileRoutesById {
  __root__: typeof rootRouteImport;
${fullPathMap}
}
export interface FileRouteTypes {
  fileRoutesByFullPath: FileRoutesByFullPath;
  fullPaths: ${fullPathsUnion};
  fileRoutesByTo: FileRoutesByTo;
  to: ${fullPathsUnion};
  id: ${idsUnion};
  fileRoutesById: FileRoutesById;
}
export interface RootRouteChildren {
${childrenFields}
}

declare module "@tanstack/react-router" {
  interface FileRoutesByPath {
${fileRoutesByPath}
  }
}

const rootRouteChildren: RootRouteChildren = {
${childrenValues}
};
export const routeTree = rootRouteImport
  ._addFileChildren(rootRouteChildren)
  ._addFileTypes<FileRouteTypes>();
`;
}

export const tanstackRouterModule: ScaffoldModule = {
  id: "web-router-tanstack",
  name: "Frontend Router (TanStack Router)",
  phase: "web",
  when: (c) => c.router === "tanstack-router",
  apply(ctx) {
    ctx.addDep("apps/web", "@tanstack/react-router");
    ctx.addDevDep("apps/web", "@tanstack/react-router-devtools");

    writeSharedWebViews(ctx);

    const extraRoutes = ctx.getWebRoutes();

    ctx.writeFile("apps/web/tsr.config.json", `${JSON.stringify(TSR_CONFIG, null, 2)}\n`);
    ctx.writeFile("apps/web/src/routes/__root.tsx", buildRootRoute(ctx));
    ctx.writeFile("apps/web/src/routes/index.tsx", INDEX_ROUTE);
    ctx.writeFile("apps/web/src/routes/about.tsx", ABOUT_ROUTE);
    for (const route of extraRoutes) {
      ctx.writeFile(`apps/web/src/routes/${route.fileBasename}.tsx`, buildExtraRouteFile(route));
    }
    ctx.writeFile("apps/web/src/routeTree.gen.ts", buildRouteTreeGen(extraRoutes));

    const routerImport = `import { RouterProvider, createRouter } from "@tanstack/react-router";\nimport { routeTree } from "./routeTree.gen";`;
    const routerSetup = `const router = createRouter({ routeTree });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}`;

    ctx.writeFile(
      "apps/web/src/main.tsx",
      buildProviderWrappedMain(
        ctx,
        routerImport,
        routerSetup,
        `<RouterProvider router={router} />`,
      ),
    );
  },
};
