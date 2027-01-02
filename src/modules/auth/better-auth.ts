import type { ProjectContext } from "../../core/context.ts";
import type { ScaffoldModule } from "../../core/types.ts";

const AUTH_TSCONFIG = {
  extends: "../../tsconfig.base.json",
  compilerOptions: {
    types: ["bun"],
  },
  include: ["src"],
};

const DRIZZLE_AUTH_SCHEMA = `import { boolean, pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").default(false).notNull(),
  image: text("image"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  token: text("token").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
});

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});
`;

const DRIZZLE_SQLITE_AUTH_SCHEMA = `import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const user = sqliteTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: integer("email_verified", { mode: "boolean" }).default(false).notNull(),
  image: text("image"),
  createdAt: integer("created_at", { mode: "timestamp" })
    .$defaultFn(() => new Date())
    .notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .$defaultFn(() => new Date())
    .notNull(),
});

export const session = sqliteTable("session", {
  id: text("id").primaryKey(),
  expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
  token: text("token").notNull().unique(),
  createdAt: integer("created_at", { mode: "timestamp" })
    .$defaultFn(() => new Date())
    .notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .$defaultFn(() => new Date())
    .notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
});

export const account = sqliteTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: integer("access_token_expires_at", { mode: "timestamp" }),
  refreshTokenExpiresAt: integer("refresh_token_expires_at", { mode: "timestamp" }),
  scope: text("scope"),
  password: text("password"),
  createdAt: integer("created_at", { mode: "timestamp" })
    .$defaultFn(() => new Date())
    .notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .$defaultFn(() => new Date())
    .notNull(),
});

export const verification = sqliteTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp" })
    .$defaultFn(() => new Date())
    .notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .$defaultFn(() => new Date())
    .notNull(),
});
`;

function buildDrizzleAuthIndex(provider: "pg" | "sqlite"): string {
  return `import { account, db, session, user, verification } from "@workspace/db";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";

const authSchema = {
  user,
  session,
  account,
  verification,
};

const rawEnv =
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};

const DEV_FALLBACK_SECRET = "dev-only-better-auth-secret-change-me";
const PLACEHOLDER_SECRETS = new Set([
  DEV_FALLBACK_SECRET,
  "replace-with-a-32-char-random-secret-key",
]);

function resolveBetterAuthSecret(env: Record<string, string | undefined>): string {
  const configured = (env.BETTER_AUTH_SECRET ?? "").trim();

  if (env.NODE_ENV === "production") {
    if (!configured || configured.length < 32 || PLACEHOLDER_SECRETS.has(configured)) {
      throw new Error(
        "BETTER_AUTH_SECRET must be set to a unique secret of at least 32 characters in production.",
      );
    }
    return configured;
  }

  return configured || DEV_FALLBACK_SECRET;
}

const corsOrigin = rawEnv.CORS_ORIGIN ?? "http://localhost:3000";
const baseURL = rawEnv.BETTER_AUTH_URL ?? "http://localhost:3001";
const secret = resolveBetterAuthSecret(rawEnv);

const authInstance = betterAuth({
  database: drizzleAdapter(db, {
    provider: "${provider}",
    schema: authSchema,
  }),
  emailAndPassword: {
    enabled: true,
  },
  secret,
  baseURL,
  trustedOrigins: [corsOrigin],
});

export type Auth = typeof authInstance;

export async function getAuth(): Promise<Auth> {
  return authInstance;
}

export async function handleAuthRequest(request: Request): Promise<Response> {
  const auth = await getAuth();
  return auth.handler(request);
}

export async function getSession(headers: Headers) {
  const auth = await getAuth();
  return auth.api.getSession({ headers });
}
`;
}

const MONGOOSE_AUTH_INDEX = `import { connectDb, getMongoClient } from "@workspace/db";
import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";

const rawEnv =
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};

const DEV_FALLBACK_SECRET = "dev-only-better-auth-secret-change-me";
const PLACEHOLDER_SECRETS = new Set([
  DEV_FALLBACK_SECRET,
  "replace-with-a-32-char-random-secret-key",
]);

function resolveBetterAuthSecret(env: Record<string, string | undefined>): string {
  const configured = (env.BETTER_AUTH_SECRET ?? "").trim();

  if (env.NODE_ENV === "production") {
    if (!configured || configured.length < 32 || PLACEHOLDER_SECRETS.has(configured)) {
      throw new Error(
        "BETTER_AUTH_SECRET must be set to a unique secret of at least 32 characters in production.",
      );
    }
    return configured;
  }

  return configured || DEV_FALLBACK_SECRET;
}

const corsOrigin = rawEnv.CORS_ORIGIN ?? "http://localhost:3000";
const baseURL = rawEnv.BETTER_AUTH_URL ?? "http://localhost:3001";
const secret = resolveBetterAuthSecret(rawEnv);

function createAuth(db: ReturnType<Awaited<ReturnType<typeof getMongoClient>>["db"]>) {
  return betterAuth({
    database: mongodbAdapter(db),
    emailAndPassword: {
      enabled: true,
    },
    secret,
    baseURL,
    trustedOrigins: [corsOrigin],
  });
}

export type Auth = ReturnType<typeof createAuth>;

let authPromise: Promise<Auth> | null = null;

export async function getAuth(): Promise<Auth> {
  if (!authPromise) {
    authPromise = (async () => {
      await connectDb();
      const client = await getMongoClient();
      return createAuth(client.db());
    })().catch((err) => {
      authPromise = null;
      throw err;
    });
  }

  return authPromise;
}

export async function handleAuthRequest(request: Request): Promise<Response> {
  const auth = await getAuth();
  return auth.handler(request);
}

export async function getSession(headers: Headers) {
  const auth = await getAuth();
  return auth.api.getSession({ headers });
}
`;

const WEB_AUTH_CLIENT = `import { createAuthClient } from "better-auth/react";
import { getApiOrigin } from "../env";

export const authClient = createAuthClient({
  baseURL: getApiOrigin(),
});

export const { useSession, signIn, signUp, signOut } = authClient;
`;

function buildShadcnAuthView(): string {
  return `import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";
import { Input } from "@workspace/ui/components/input";
import { Loader2, LogOut, ShieldCheck } from "lucide-react";
import { type FormEvent, useState } from "react";
import { signIn, signOut, signUp, useSession } from "../lib/auth-client";

type AuthMode = "sign-in" | "sign-up";

export function AuthView() {
  const { data: session, isPending } = useSession();
  const [mode, setMode] = useState<AuthMode>("sign-in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      if (mode === "sign-up") {
        const result = await signUp.email({
          name: name.trim(),
          email: email.trim(),
          password,
        });
        if (result.error) {
          setError(result.error.message ?? "Unable to create account.");
        }
      } else {
        const result = await signIn.email({
          email: email.trim(),
          password,
        });
        if (result.error) {
          setError(result.error.message ?? "Invalid email or password.");
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication request failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await signOut();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sign out.");
    } finally {
      setSubmitting(false);
    }
  };

  if (isPending) {
    return (
      <div className="mx-auto flex w-full max-w-md flex-col px-4 py-12">
        <Card>
          <CardContent className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            Checking session...
          </CardContent>
        </Card>
      </div>
    );
  }

  if (session?.user) {
    return (
      <div className="mx-auto flex w-full max-w-md flex-col px-4 py-12">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-lg">
                <ShieldCheck className="size-4 text-primary" />
                Signed in
              </CardTitle>
              <Badge variant="secondary">Active session</Badge>
            </div>
            <CardDescription>You are authenticated with Better Auth.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">Name</span>
              <span className="font-medium">{session.user.name}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">Email</span>
              <span className="font-mono text-xs">{session.user.email}</span>
            </div>
            {error ? <p className="text-xs text-destructive">{error}</p> : null}
          </CardContent>
          <CardFooter>
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={() => void handleSignOut()}
              disabled={submitting}
            >
              {submitting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <LogOut className="size-4" />
              )}
              Sign out
            </Button>
          </CardFooter>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-md flex-col px-4 py-12">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-lg">
              {mode === "sign-in" ? "Sign in" : "Create an account"}
            </CardTitle>
            <Badge variant="outline">Better Auth</Badge>
          </div>
          <CardDescription>
            {mode === "sign-in"
              ? "Sign in with your email and password."
              : "Register a new email and password account."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
            {mode === "sign-up" ? (
              <div className="space-y-1.5">
                <label htmlFor="auth-name" className="text-sm font-medium">
                  Name
                </label>
                <Input
                  id="auth-name"
                  type="text"
                  autoComplete="name"
                  placeholder="Ada Lovelace"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  required
                  disabled={submitting}
                />
              </div>
            ) : null}

            <div className="space-y-1.5">
              <label htmlFor="auth-email" className="text-sm font-medium">
                Email
              </label>
              <Input
                id="auth-email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
                disabled={submitting}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="auth-password" className="text-sm font-medium">
                Password
              </label>
              <Input
                id="auth-password"
                type="password"
                autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
                placeholder="••••••••"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                minLength={8}
                required
                disabled={submitting}
              />
            </div>

            {error ? <p className="text-xs text-destructive">{error}</p> : null}

            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
              {mode === "sign-in" ? "Sign in" : "Create account"}
            </Button>
          </form>
        </CardContent>
        <CardFooter className="justify-center">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setError(null);
              setMode(mode === "sign-in" ? "sign-up" : "sign-in");
            }}
            disabled={submitting}
          >
            {mode === "sign-in"
              ? "Need an account? Sign up"
              : "Already have an account? Sign in"}
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
`;
}

function buildPlainAuthView(): string {
  return `import { type FormEvent, useState } from "react";
import { signIn, signOut, signUp, useSession } from "../lib/auth-client";

type AuthMode = "sign-in" | "sign-up";

export function AuthView() {
  const { data: session, isPending } = useSession();
  const [mode, setMode] = useState<AuthMode>("sign-in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      if (mode === "sign-up") {
        const result = await signUp.email({
          name: name.trim(),
          email: email.trim(),
          password,
        });
        if (result.error) {
          setError(result.error.message ?? "Unable to create account.");
        }
      } else {
        const result = await signIn.email({
          email: email.trim(),
          password,
        });
        if (result.error) {
          setError(result.error.message ?? "Invalid email or password.");
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication request failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await signOut();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sign out.");
    } finally {
      setSubmitting(false);
    }
  };

  if (isPending) {
    return (
      <div className="page-stack">
        <section className="card">
          <p className="muted">Checking session...</p>
        </section>
      </div>
    );
  }

  if (session?.user) {
    return (
      <div className="page-stack">
        <section className="card">
          <div className="row">
            <h1 className="section-title">Signed in</h1>
            <span className="badge badge-ok">Active session</span>
          </div>
          <p className="muted mt-sm">You are authenticated with Better Auth.</p>

          <div className="card-stack">
            <div className="row">
              <span className="muted">Name</span>
              <span className="item-title">{session.user.name}</span>
            </div>
            <div className="row">
              <span className="muted">Email</span>
              <span className="item-meta">{session.user.email}</span>
            </div>
          </div>

          {error ? <p className="badge badge-error mt-sm">{error}</p> : null}

          <div className="mt-md">
            <button
              type="button"
              className="btn"
              onClick={() => void handleSignOut()}
              disabled={submitting}
            >
              {submitting ? "Signing out..." : "Sign out"}
            </button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="page-stack">
      <section className="card">
        <div className="row">
          <h1 className="section-title">
            {mode === "sign-in" ? "Sign in" : "Create an account"}
          </h1>
          <span className="badge">Better Auth</span>
        </div>
        <p className="muted mt-sm">
          {mode === "sign-in"
            ? "Sign in with your email and password."
            : "Register a new email and password account."}
        </p>

        <form onSubmit={(event) => void handleSubmit(event)} className="card-stack">
          {mode === "sign-up" ? (
            <div>
              <label htmlFor="auth-name" className="muted">
                Name
              </label>
              <input
                id="auth-name"
                type="text"
                className="input mt-sm"
                autoComplete="name"
                placeholder="Ada Lovelace"
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
                disabled={submitting}
              />
            </div>
          ) : null}

          <div>
            <label htmlFor="auth-email" className="muted">
              Email
            </label>
            <input
              id="auth-email"
              type="email"
              className="input mt-sm"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
              disabled={submitting}
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="muted">
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              className="input mt-sm"
              autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
              placeholder="••••••••"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              minLength={8}
              required
              disabled={submitting}
            />
          </div>

          {error ? <p className="badge badge-error">{error}</p> : null}

          <div className="row mt-sm">
            <button type="submit" className="btn" disabled={submitting}>
              {submitting
                ? "Please wait..."
                : mode === "sign-in"
                  ? "Sign in"
                  : "Create account"}
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => {
                setError(null);
                setMode(mode === "sign-in" ? "sign-up" : "sign-in");
              }}
              disabled={submitting}
            >
              {mode === "sign-in" ? "Need an account? Sign up" : "Have an account? Sign in"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
`;
}

function buildShadcnAuthNav(ctx: ProjectContext): string {
  const linkImport =
    ctx.config.router === "tanstack-router"
      ? `import { Link } from "@tanstack/react-router";`
      : `import { Link } from "react-router";`;

  return `${linkImport}
import { Button, buttonVariants } from "@workspace/ui/components/button";
import { signOut, useSession } from "../lib/auth-client";

export function AuthNav() {
  const { data: session, isPending } = useSession();

  if (isPending) {
    return null;
  }

  if (session?.user) {
    return (
      <div className="flex items-center gap-2">
        <span className="hidden max-w-44 truncate text-xs text-muted-foreground sm:inline">
          {session.user.email}
        </span>
        <Button type="button" variant="outline" size="sm" onClick={() => void signOut()}>
          Sign out
        </Button>
      </div>
    );
  }

  return (
    <Link to="/auth" className={buttonVariants({ variant: "outline", size: "sm" })}>
      Sign in
    </Link>
  );
}
`;
}

function buildPlainAuthNav(ctx: ProjectContext): string {
  const linkImport =
    ctx.config.router === "tanstack-router"
      ? `import { Link } from "@tanstack/react-router";`
      : `import { Link } from "react-router";`;

  return `${linkImport}
import { signOut, useSession } from "../lib/auth-client";

export function AuthNav() {
  const { data: session, isPending } = useSession();

  if (isPending) {
    return null;
  }

  if (session?.user) {
    return (
      <div className="row">
        <span className="muted">{session.user.email}</span>
        <button type="button" className="btn" onClick={() => void signOut()}>
          Sign out
        </button>
      </div>
    );
  }

  return (
    <Link to="/auth" className="btn">
      Sign in
    </Link>
  );
}
`;
}

export const betterAuthModule: ScaffoldModule = {
  id: "auth-better-auth",
  name: "Authentication (Better Auth)",
  phase: "auth",
  when: (c) => c.auth === "better-auth",
  apply(ctx) {
    ctx.ensurePackage("packages/auth", {
      name: "@workspace/auth",
      version: "0.1.0",
      private: true,
      type: "module",
    });

    ctx.addExport("packages/auth", ".", "./src/index.ts");

    ctx.addDep("packages/auth", "better-auth");
    ctx.addDep("packages/auth", "@workspace/db", "workspace:*");

    ctx.addDevDep("packages/auth", "typescript");
    ctx.addDevDep("packages/auth", "@types/bun");

    ctx.addScript("packages/auth", "typecheck", "tsc --noEmit");

    ctx.writeFile("packages/auth/tsconfig.json", `${JSON.stringify(AUTH_TSCONFIG, null, 2)}\n`);

    if (ctx.config.orm === "drizzle") {
      const isSqlite = ctx.config.database === "sqlite";
      ctx.writeFile(
        "packages/db/src/schema/auth.ts",
        isSqlite ? DRIZZLE_SQLITE_AUTH_SCHEMA : DRIZZLE_AUTH_SCHEMA,
      );
      ctx.appendFile("packages/db/src/schema/index.ts", '\nexport * from "./auth";\n');
      ctx.writeFile(
        "packages/auth/src/index.ts",
        buildDrizzleAuthIndex(isSqlite ? "sqlite" : "pg"),
      );
    } else if (ctx.config.orm === "mongoose") {
      ctx.writeFile("packages/auth/src/index.ts", MONGOOSE_AUTH_INDEX);
    }

    ctx.addDep("apps/api", "@workspace/auth", "workspace:*");

    ctx.addEnvVar({
      key: "BETTER_AUTH_SECRET",
      defaultValue: "replace-with-a-32-char-random-secret-key",
      scope: "api",
      required: true,
      comment: "Better Auth signing secret (min 32 chars in production)",
    });
    ctx.addEnvVar({
      key: "BETTER_AUTH_URL",
      defaultValue: "http://localhost:3001",
      scope: "api",
      comment: "Better Auth base URL",
    });

    ctx.addApiEnvField(
      "BETTER_AUTH_SECRET",
      `z
    .string()
    .trim()
    .default("")
    .transform((val) => {
      const nodeEnv = (
        globalThis as { process?: { env?: Record<string, string | undefined> } }
      ).process?.env?.NODE_ENV;
      if (nodeEnv === "production") {
        return val;
      }
      return val || "dev-only-better-auth-secret-change-me";
    })
    .refine(
      (val) => {
        const nodeEnv = (
          globalThis as { process?: { env?: Record<string, string | undefined> } }
        ).process?.env?.NODE_ENV;
        if (nodeEnv !== "production") {
          return val.length >= 16;
        }
        return (
          val.length >= 32 &&
          val !== "dev-only-better-auth-secret-change-me" &&
          val !== "replace-with-a-32-char-random-secret-key"
        );
      },
      {
        message:
          "BETTER_AUTH_SECRET must be a unique secret of at least 32 characters in production",
      },
    )`,
    );
    ctx.addApiEnvField("BETTER_AUTH_URL", 'z.string().default("http://localhost:3001")');

    if (ctx.config.api === "hono") {
      ctx.addApiSetupHook({
        imports: ['import { getSession, handleAuthRequest } from "@workspace/auth";'],
        routes: [
          '.on(["POST", "GET"], "/api/auth/*", (c) => handleAuthRequest(c.req.raw))',
          `.get("/api/me", async (c) => {
    const session = await getSession(c.req.raw.headers);
    if (!session) {
      return c.json({ error: "Unauthorized" }, 401);
    }
    return c.json({ user: session.user });
  })`,
        ],
      });
    } else if (ctx.config.api === "elysia") {
      ctx.addApiSetupHook({
        imports: ['import { getSession, handleAuthRequest } from "@workspace/auth";'],
        routes: [
          '.all("/api/auth/*", ({ request }) => handleAuthRequest(request), { parse: "none" })',
          `.get("/api/me", async ({ request, set }) => {
    const session = await getSession(request.headers);
    if (!session) {
      set.status = 401;
      return { error: "Unauthorized" };
    }
    return { user: session.user };
  })`,
        ],
      });
    }

    ctx.addDep("apps/web", "better-auth");
    ctx.writeFile("apps/web/src/lib/auth-client.ts", WEB_AUTH_CLIENT);
    ctx.writeFile(
      "apps/web/src/components/auth-view.tsx",
      ctx.config.shadcn ? buildShadcnAuthView() : buildPlainAuthView(),
    );
    ctx.writeFile(
      "apps/web/src/components/auth-nav.tsx",
      ctx.config.shadcn ? buildShadcnAuthNav(ctx) : buildPlainAuthNav(ctx),
    );

    ctx.addWebRoute({
      path: "/auth",
      fileBasename: "auth",
      importPath: "@/components/auth-view",
      componentName: "AuthView",
      navLabel: "Auth",
    });
    ctx.addWebNavHook({
      importLine: 'import { AuthNav } from "@/components/auth-nav";',
      headerRightJsx: "<AuthNav />",
    });
  },
};
