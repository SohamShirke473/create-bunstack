import type { ProjectContext } from "../../../core/context.ts";
import type { ScaffoldModule, WebRouteEntry } from "../../../core/types.ts";
import {
  buildProviderWrappedMain,
  getNavHookParts,
  wrapWithRouterProviders,
  writeSharedWebViews,
} from "./common.ts";

function normalizeRouterPath(routePath: string): string {
  return routePath.startsWith("/") ? routePath : `/${routePath}`;
}

function normalizeChildPath(routePath: string): string {
  return routePath.replace(/^\/+/, "");
}

function buildRootLayout(ctx: ProjectContext): string {
  const { imports: navImports, rightItems } = getNavHookParts(ctx);
  const extraRoutes = ctx.getWebRoutes();
  const hasShadcn = ctx.config.shadcn;

  const shadcnNavLinks = extraRoutes
    .filter((r) => Boolean(r.navLabel))
    .map(
      (r) => `              <NavLink
                to="${normalizeRouterPath(r.path)}"
                className={({ isActive }) =>
                  isActive
                    ? "font-medium text-foreground"
                    : "text-muted-foreground transition-colors hover:text-foreground"
                }
              >
                ${r.navLabel}
              </NavLink>`,
    )
    .join("\n");

  const plainNavLinks = extraRoutes
    .filter((r) => Boolean(r.navLabel))
    .map(
      (r) =>
        `              <NavLink to="${normalizeRouterPath(r.path)}" className={({ isActive }) => (isActive ? "active" : undefined)}>\n                ${r.navLabel}\n              </NavLink>`,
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
              <NavLink
                to="/"
                end
                className={({ isActive }) =>
                  isActive
                    ? "font-medium text-foreground"
                    : "text-muted-foreground transition-colors hover:text-foreground"
                }
              >
                Home
              </NavLink>
              <NavLink
                to="/about"
                className={({ isActive }) =>
                  isActive
                    ? "font-medium text-foreground"
                    : "text-muted-foreground transition-colors hover:text-foreground"
                }
              >
                About
              </NavLink>${shadcnNavLinks ? `\n${shadcnNavLinks}` : ""}
            </nav>
          </div>${rightSlot}
        </div>
      </header>
      <main className="flex-1">
        <Outlet />
      </main>
    </div>`
    : `    <div className="app-shell">
      <header className="app-header">
        <div className="header-inner">
          <div className="header-left">
            <Link to="/" className="brand-link">
              ${ctx.config.projectName}
            </Link>
            <nav className="app-nav">
              <NavLink to="/" end className={({ isActive }) => (isActive ? "active" : undefined)}>
                Home
              </NavLink>
              <NavLink to="/about" className={({ isActive }) => (isActive ? "active" : undefined)}>
                About
              </NavLink>${plainNavLinks ? `\n${plainNavLinks}` : ""}
            </nav>
          </div>${rightSlot}
        </div>
      </header>
      <main className="app-main">
        <Outlet />
      </main>
    </div>`;

  const wrapped = wrapWithRouterProviders(ctx, shellJsx, "    ");
  const allExtraImports = [...navImports, ...wrapped.imports];
  const extraImportsBlock = allExtraImports.length > 0 ? `\n${allExtraImports.join("\n")}` : "";

  return `import { Link, NavLink, Outlet } from "react-router";${extraImportsBlock}

export function RootLayout() {
  return (
${wrapped.jsx}
  );
}
`;
}

function toRouterImportPath(importPath: string): string {
  // WebRouteEntry.importPath is authored relative to src/routes/* (e.g. "../components/foo").
  // router.tsx lives in src/router.tsx, so normalize "../" -> "./".
  if (importPath.startsWith("../")) {
    return `./${importPath.slice(3)}`;
  }
  return importPath;
}

function buildRouterFile(extraRoutes: WebRouteEntry[]): string {
  const extraImports = extraRoutes
    .map((r) => `import { ${r.componentName} } from "${toRouterImportPath(r.importPath)}";`)
    .join("\n");

  const extraChildren = extraRoutes
    .map(
      (r) => `      {
        path: "${normalizeChildPath(r.path)}",
        element: <${r.componentName} />,
      },`,
    )
    .join("\n");

  return `import { createBrowserRouter } from "react-router";
import { AboutView } from "./components/about-view";
${extraImports ? `${extraImports}\n` : ""}import { HomeView } from "./components/home-view";
import { RootLayout } from "./routes/root-layout";

export const router = createBrowserRouter([
  {
    path: "/",
    element: <RootLayout />,
    children: [
      {
        index: true,
        element: <HomeView />,
      },
      {
        path: "about",
        element: <AboutView />,
      },${extraChildren ? `\n${extraChildren}` : ""}
    ],
  },
]);
`;
}

export const reactRouterModule: ScaffoldModule = {
  id: "web-router-react-router",
  name: "Frontend Router (React Router)",
  phase: "web",
  when: (c) => c.router === "react-router",
  apply(ctx) {
    ctx.addDep("apps/web", "react-router");

    writeSharedWebViews(ctx);

    const extraRoutes = ctx.getWebRoutes();

    ctx.writeFile("apps/web/src/routes/root-layout.tsx", buildRootLayout(ctx));
    ctx.writeFile("apps/web/src/router.tsx", buildRouterFile(extraRoutes));

    const routerImport = `import { RouterProvider } from "react-router";\nimport { router } from "./router";`;

    ctx.writeFile(
      "apps/web/src/main.tsx",
      buildProviderWrappedMain(ctx, routerImport, "", `<RouterProvider router={router} />`),
    );
  },
};
