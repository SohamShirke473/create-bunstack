import type { ProjectContext } from "../../core/context.ts";
import type { ScaffoldModule } from "../../core/types.ts";

const AUTH_PACKAGE_TSCONFIG = {
  extends: "../../tsconfig.base.json",
  compilerOptions: {
    types: ["bun"],
  },
  include: ["src"],
};

function buildClerkBackendIndex(): string {
  return `import { createClerkClient } from "@clerk/backend";

export interface ClerkSessionInfo {
  userId: string;
  sessionId: string | null;
}

function getRuntimeEnv(): Record<string, string | undefined> {
  return (
    (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {}
  );
}

function getEnvValue(key: string): string {
  return getRuntimeEnv()[key]?.trim() ?? "";
}

export function getClerkClient() {
  const secretKey = getEnvValue("CLERK_SECRET_KEY");
  const publishableKey = getEnvValue("CLERK_PUBLISHABLE_KEY");

  return createClerkClient({
    secretKey,
    ...(publishableKey ? { publishableKey } : {}),
  });
}

export async function getClerkSession(request: Request): Promise<ClerkSessionInfo | null> {
  const secretKey = getEnvValue("CLERK_SECRET_KEY");
  const publishableKey = getEnvValue("CLERK_PUBLISHABLE_KEY");
  if (!secretKey || !publishableKey) {
    return null;
  }

  const corsOrigin = getEnvValue("CORS_ORIGIN") || "http://localhost:3000";
  const clerkClient = getClerkClient();
  const state = await clerkClient.authenticateRequest(request, {
    authorizedParties: [corsOrigin],
  });
  if (!state.isAuthenticated) {
    return null;
  }

  const auth = state.toAuth();
  if (!auth || !("userId" in auth) || typeof auth.userId !== "string" || !auth.userId) {
    return null;
  }

  const sessionId =
    "sessionId" in auth && typeof auth.sessionId === "string" ? auth.sessionId : null;

  return {
    userId: auth.userId,
    sessionId,
  };
}
`;
}

function buildClerkProviderFile(): string {
  return `import { ClerkProvider } from "@clerk/react";
import type { ReactNode } from "react";
import { webEnv } from "@/env";

export function AppClerkProvider({ children }: { children: ReactNode }) {
  if (!webEnv.clerkPublishableKey) {
    return children;
  }

  return <ClerkProvider publishableKey={webEnv.clerkPublishableKey}>{children}</ClerkProvider>;
}
`;
}

function buildClerkNavFile(ctx: ProjectContext): string {
  const routerImport =
    ctx.config.router === "tanstack-router"
      ? `import { Link } from "@tanstack/react-router";`
      : `import { Link } from "react-router";`;

  if (ctx.config.shadcn) {
    return `import { Show, SignInButton, UserButton } from "@clerk/react";
${routerImport}
import { Button } from "@workspace/ui/components/button";
import { webEnv } from "@/env";

export function ClerkNav() {
  if (!webEnv.clerkPublishableKey) {
    return (
      <Link
        to="/auth"
        className="text-xs text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
      >
        Clerk key needed
      </Link>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <Show when="signed-out">
        <SignInButton mode="modal">
          <Button type="button" size="sm">
            Sign in
          </Button>
        </SignInButton>
      </Show>
      <Show when="signed-in">
        <UserButton />
      </Show>
    </div>
  );
}
`;
  }

  return `import { Show, SignInButton, UserButton } from "@clerk/react";
${routerImport}
import { webEnv } from "@/env";

export function ClerkNav() {
  if (!webEnv.clerkPublishableKey) {
    return (
      <Link to="/auth" className="badge">
        Clerk key needed
      </Link>
    );
  }

  return (
    <div className="row">
      <Show when="signed-out">
        <SignInButton mode="modal">
          <button type="button" className="btn">
            Sign in
          </button>
        </SignInButton>
      </Show>
      <Show when="signed-in">
        <UserButton />
      </Show>
    </div>
  );
}
`;
}

function buildAuthViewFile(ctx: ProjectContext, webPublishableKeyName: string): string {
  if (ctx.config.shadcn) {
    return `import { Show, SignInButton, UserButton, useUser } from "@clerk/react";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";
import { webEnv } from "@/env";

function ClerkSetupCard() {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-8">
      <section className="space-y-1">
        <h1 className="text-3xl font-semibold tracking-tight">Account</h1>
        <p className="text-sm text-muted-foreground">
          Configure Clerk environment variables to enable authentication.
        </p>
      </section>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Clerk Keys Required</CardTitle>
          <CardDescription>
            Add your keys from dashboard.clerk.com to your root .env file, then restart the dev
            server.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="rounded-md border border-border bg-muted/40 p-3 font-mono text-xs">
            <p>${webPublishableKeyName}=pk_test_...</p>
            <p>CLERK_PUBLISHABLE_KEY=pk_test_...</p>
            <p>CLERK_SECRET_KEY=sk_test_...</p>
          </div>
          <p className="text-muted-foreground">
            Once configured, ClerkProvider activates automatically and /api/me verifies incoming
            sessions with @clerk/backend.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

function ClerkAccountPanel() {
  const { user, isLoaded } = useUser();

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-8">
      <section className="space-y-1">
        <h1 className="text-3xl font-semibold tracking-tight">Account</h1>
        <p className="text-sm text-muted-foreground">
          Managed by Clerk with server-side verification on /api/me.
        </p>
      </section>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Session Status</CardTitle>
          <CardDescription>
            Sign in with Clerk to test authenticated requests against apps/api.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Show when="signed-out">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">You are currently signed out.</p>
              <SignInButton mode="modal">
                <Button type="button">Sign in</Button>
              </SignInButton>
            </div>
          </Show>

          <Show when="signed-in">
            <div className="flex items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-sm font-medium">
                  {isLoaded ? (user?.fullName ?? user?.username ?? "Signed-in user") : "Loading..."}
                </p>
                <p className="text-xs text-muted-foreground">
                  {user?.primaryEmailAddress?.emailAddress ?? user?.id ?? ""}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <Badge variant="secondary">Authenticated</Badge>
                <UserButton />
              </div>
            </div>
          </Show>
        </CardContent>
      </Card>
    </div>
  );
}

export function AuthView() {
  if (!webEnv.clerkPublishableKey) {
    return <ClerkSetupCard />;
  }

  return <ClerkAccountPanel />;
}
`;
  }

  return `import { Show, SignInButton, UserButton, useUser } from "@clerk/react";
import { webEnv } from "@/env";

function ClerkSetupCard() {
  return (
    <div className="page-stack">
      <section>
        <h1 className="page-title">Account</h1>
        <p className="muted mt-sm">
          Configure Clerk environment variables to enable authentication.
        </p>
      </section>

      <section className="card">
        <h2 className="section-title">Clerk Keys Required</h2>
        <p className="muted mt-sm">
          Add your keys from dashboard.clerk.com to your root .env file, then restart the dev
          server.
        </p>
        <pre className="item-row mt-md">
          <code>
            {[
              "${webPublishableKeyName}=pk_test_...",
              "CLERK_PUBLISHABLE_KEY=pk_test_...",
              "CLERK_SECRET_KEY=sk_test_...",
            ].join("\\n")}
          </code>
        </pre>
      </section>
    </div>
  );
}

function ClerkAccountPanel() {
  const { user, isLoaded } = useUser();

  return (
    <div className="page-stack">
      <section>
        <h1 className="page-title">Account</h1>
        <p className="muted mt-sm">Managed by Clerk with server-side verification on /api/me.</p>
      </section>

      <section className="card">
        <h2 className="section-title">Session Status</h2>
        <div className="mt-md">
          <Show when="signed-out">
            <div className="row">
              <span className="muted">You are currently signed out.</span>
              <SignInButton mode="modal">
                <button type="button" className="btn">
                  Sign in
                </button>
              </SignInButton>
            </div>
          </Show>

          <Show when="signed-in">
            <div className="row">
              <div>
                <p className="item-title">
                  {isLoaded ? (user?.fullName ?? user?.username ?? "Signed-in user") : "Loading..."}
                </p>
                <p className="muted">{user?.primaryEmailAddress?.emailAddress ?? user?.id ?? ""}</p>
              </div>
              <div className="row">
                <span className="badge badge-ok">Authenticated</span>
                <UserButton />
              </div>
            </div>
          </Show>
        </div>
      </section>
    </div>
  );
}

export function AuthView() {
  if (!webEnv.clerkPublishableKey) {
    return <ClerkSetupCard />;
  }

  return <ClerkAccountPanel />;
}
`;
}

export const clerkAuthModule: ScaffoldModule = {
  id: "auth-clerk",
  name: "Authentication (Clerk)",
  phase: "auth",
  when: (c) => c.auth === "clerk",
  apply(ctx: ProjectContext): void {
    const webPublishableKeyName =
      ctx.config.bundler === "vite"
        ? "VITE_CLERK_PUBLISHABLE_KEY"
        : "BUN_PUBLIC_CLERK_PUBLISHABLE_KEY";

    // 1. packages/auth (@workspace/auth)
    ctx.ensurePackage("packages/auth", {
      name: "@workspace/auth",
      version: "0.1.0",
      private: true,
      type: "module",
    });
    ctx.addExport("packages/auth", ".", "./src/index.ts");
    ctx.addDep("packages/auth", "@clerk/backend");
    ctx.addDevDep("packages/auth", "typescript");
    ctx.addDevDep("packages/auth", "@types/bun");
    ctx.addScript("packages/auth", "typecheck", "tsc --noEmit");
    ctx.writeFile(
      "packages/auth/tsconfig.json",
      `${JSON.stringify(AUTH_PACKAGE_TSCONFIG, null, 2)}\n`,
    );
    ctx.writeFile("packages/auth/src/index.ts", buildClerkBackendIndex());

    // 2. Backend API wiring (apps/api)
    ctx.addDep("apps/api", "@workspace/auth", "workspace:*");

    ctx.addEnvVar({
      key: "CLERK_SECRET_KEY",
      defaultValue: "",
      scope: "api",
      comment: "Clerk secret key from https://dashboard.clerk.com",
    });
    ctx.addEnvVar({
      key: "CLERK_PUBLISHABLE_KEY",
      defaultValue: "",
      scope: "api",
      comment: "Clerk publishable key for backend request verification",
    });
    ctx.addEnvVar({
      key: webPublishableKeyName,
      defaultValue: "",
      scope: "web",
      comment: "Clerk publishable key for frontend",
    });

    ctx.addApiEnvField("CLERK_SECRET_KEY", 'z.string().default("")');
    ctx.addApiEnvField("CLERK_PUBLISHABLE_KEY", 'z.string().default("")');

    ctx.addWebEnvField({
      name: "clerkPublishableKey",
      envSuffix: "CLERK_PUBLISHABLE_KEY",
      zodExpr: 'z.string().default("")',
    });

    if (ctx.config.api === "hono") {
      ctx.addApiSetupHook({
        imports: ['import { getClerkSession } from "@workspace/auth";'],
        routes: [
          `.get("/api/me", async (c) => {
    const session = await getClerkSession(c.req.raw);
    if (!session) {
      return c.json({ error: "Unauthorized" }, 401);
    }
    return c.json({ user: session });
  })`,
        ],
      });
    } else {
      ctx.addApiSetupHook({
        imports: ['import { getClerkSession } from "@workspace/auth";'],
        routes: [
          `.get("/api/me", async ({ request, set }) => {
    const session = await getClerkSession(request);
    if (!session) {
      set.status = 401;
      return { error: "Unauthorized" };
    }
    return { user: session };
  })`,
        ],
      });
    }

    // 3. Frontend wiring (apps/web)
    ctx.addDep("apps/web", "@clerk/react");

    ctx.writeFile("apps/web/src/components/clerk-provider.tsx", buildClerkProviderFile());
    ctx.writeFile("apps/web/src/components/clerk-nav.tsx", buildClerkNavFile(ctx));
    ctx.writeFile(
      "apps/web/src/components/auth-view.tsx",
      buildAuthViewFile(ctx, webPublishableKeyName),
    );

    ctx.addWebProvider({
      importLine: 'import { AppClerkProvider } from "@/components/clerk-provider";',
      wrapperOpen: "<AppClerkProvider>",
      wrapperClose: "</AppClerkProvider>",
    });

    ctx.addWebRoute({
      path: "/auth",
      fileBasename: "auth",
      importPath: "@/components/auth-view",
      componentName: "AuthView",
      navLabel: "Account",
    });

    ctx.addWebNavHook({
      importLine: 'import { ClerkNav } from "@/components/clerk-nav";',
      headerRightJsx: "<ClerkNav />",
    });

    ctx.addNextStep(
      `Add CLERK_SECRET_KEY, CLERK_PUBLISHABLE_KEY, and ${webPublishableKeyName} from https://dashboard.clerk.com to .env`,
    );
  },
};
