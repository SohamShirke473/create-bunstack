import type { ScaffoldModule } from "../../../core/types.ts";

const UI_TSCONFIG = {
  extends: "../../tsconfig.base.json",
  compilerOptions: {
    jsx: "react-jsx",
    lib: ["ESNext", "DOM", "DOM.Iterable"],
    paths: {
      "@workspace/ui/*": ["./src/*"],
    },
  },
  include: ["src"],
};

const SHADCN_ALIASES = {
  components: "@workspace/ui/components",
  utils: "@workspace/ui/lib/utils",
  hooks: "@workspace/ui/hooks",
  lib: "@workspace/ui/lib",
  ui: "@workspace/ui/components",
};

const UI_COMPONENTS_JSON = {
  $schema: "https://ui.shadcn.com/schema.json",
  style: "base-nova",
  rsc: false,
  tsx: true,
  tailwind: {
    config: "",
    css: "src/styles/globals.css",
    baseColor: "neutral",
    cssVariables: true,
  },
  iconLibrary: "lucide",
  aliases: SHADCN_ALIASES,
};

const WEB_COMPONENTS_JSON = {
  $schema: "https://ui.shadcn.com/schema.json",
  style: "base-nova",
  rsc: false,
  tsx: true,
  tailwind: {
    config: "",
    css: "../../packages/ui/src/styles/globals.css",
    baseColor: "neutral",
    cssVariables: true,
  },
  iconLibrary: "lucide",
  aliases: {
    components: "@/components",
    utils: "@workspace/ui/lib/utils",
    hooks: "@workspace/ui/hooks",
    lib: "@workspace/ui/lib",
    ui: "@workspace/ui/components",
  },
};

const GLOBALS_CSS = `@import "tailwindcss";
@import "tw-animate-css";

@source "../../../../apps/web/src";
@source "..";

@custom-variant dark (&:is(.dark *));

:root {
  --background: oklch(1 0 0);
  --foreground: oklch(0.145 0 0);
  --card: oklch(1 0 0);
  --card-foreground: oklch(0.145 0 0);
  --popover: oklch(1 0 0);
  --popover-foreground: oklch(0.145 0 0);
  --primary: oklch(0.205 0 0);
  --primary-foreground: oklch(0.985 0 0);
  --secondary: oklch(0.97 0 0);
  --secondary-foreground: oklch(0.205 0 0);
  --muted: oklch(0.97 0 0);
  --muted-foreground: oklch(0.556 0 0);
  --accent: oklch(0.97 0 0);
  --accent-foreground: oklch(0.205 0 0);
  --destructive: oklch(0.577 0.245 27.325);
  --border: oklch(0.922 0 0);
  --input: oklch(0.922 0 0);
  --ring: oklch(0.708 0 0);
  --radius: 0.625rem;
}

.dark {
  --background: oklch(0.145 0 0);
  --foreground: oklch(0.985 0 0);
  --card: oklch(0.205 0 0);
  --card-foreground: oklch(0.985 0 0);
  --popover: oklch(0.205 0 0);
  --popover-foreground: oklch(0.985 0 0);
  --primary: oklch(0.922 0 0);
  --primary-foreground: oklch(0.205 0 0);
  --secondary: oklch(0.269 0 0);
  --secondary-foreground: oklch(0.985 0 0);
  --muted: oklch(0.269 0 0);
  --muted-foreground: oklch(0.708 0 0);
  --accent: oklch(0.269 0 0);
  --accent-foreground: oklch(0.985 0 0);
  --destructive: oklch(0.704 0.191 22.216);
  --border: oklch(1 0 0 / 10%);
  --input: oklch(1 0 0 / 15%);
  --ring: oklch(0.556 0 0);
}

@theme inline {
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --color-card: var(--card);
  --color-card-foreground: var(--card-foreground);
  --color-popover: var(--popover);
  --color-popover-foreground: var(--popover-foreground);
  --color-primary: var(--primary);
  --color-primary-foreground: var(--primary-foreground);
  --color-secondary: var(--secondary);
  --color-secondary-foreground: var(--secondary-foreground);
  --color-muted: var(--muted);
  --color-muted-foreground: var(--muted-foreground);
  --color-accent: var(--accent);
  --color-accent-foreground: var(--accent-foreground);
  --color-destructive: var(--destructive);
  --color-border: var(--border);
  --color-input: var(--input);
  --color-ring: var(--ring);
  --radius-sm: calc(var(--radius) - 4px);
  --radius-md: calc(var(--radius) - 2px);
  --radius-lg: var(--radius);
  --radius-xl: calc(var(--radius) + 4px);
}

@layer base {
  * {
    @apply border-border outline-ring/50;
  }

  body {
    @apply bg-background text-foreground antialiased;
  }
}
`;

const UTILS_TS = `import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
`;

const BUTTON_TSX = `import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cn } from "@workspace/ui/lib/utils";
import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";

const buttonVariants = cva(
  "inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium outline-none transition-all focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 [&_svg:not([class*='size-'])]:size-4 [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground shadow-xs hover:bg-primary/90",
        outline:
          "border border-input bg-background shadow-xs hover:bg-accent hover:text-accent-foreground",
        secondary: "bg-secondary text-secondary-foreground shadow-xs hover:bg-secondary/80",
        ghost: "hover:bg-accent hover:text-accent-foreground",
        destructive:
          "bg-destructive text-white shadow-xs hover:bg-destructive/90 focus-visible:ring-destructive/20",
      },
      size: {
        default: "h-9 px-4 py-2 has-[>svg]:px-3",
        sm: "h-8 gap-1.5 rounded-md px-3 text-xs has-[>svg]:px-2.5",
        lg: "h-10 rounded-md px-6 has-[>svg]:px-4",
        icon: "size-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export type ButtonProps = ComponentProps<typeof ButtonPrimitive> &
  VariantProps<typeof buttonVariants>;

function Button({ className, variant, size, ...props }: ButtonProps) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={
        typeof className === "function"
          ? (state) => cn(buttonVariants({ variant, size }), className(state))
          : cn(buttonVariants({ variant, size }), className)
      }
      {...props}
    />
  );
}

export { Button, buttonVariants };
`;

const CARD_TSX = `import { cn } from "@workspace/ui/lib/utils";
import type { ComponentProps } from "react";

function Card({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="card"
      className={cn(
        "flex flex-col gap-6 rounded-xl border border-border bg-card py-6 text-card-foreground shadow-sm",
        className,
      )}
      {...props}
    />
  );
}

function CardHeader({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="card-header"
      className={cn("flex flex-col gap-1.5 px-6", className)}
      {...props}
    />
  );
}

function CardTitle({ className, ...props }: ComponentProps<"h3">) {
  return (
    <h3
      data-slot="card-title"
      className={cn("font-semibold leading-none tracking-tight", className)}
      {...props}
    />
  );
}

function CardDescription({ className, ...props }: ComponentProps<"p">) {
  return (
    <p
      data-slot="card-description"
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  );
}

function CardContent({ className, ...props }: ComponentProps<"div">) {
  return <div data-slot="card-content" className={cn("px-6", className)} {...props} />;
}

function CardFooter({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="card-footer"
      className={cn("flex items-center px-6", className)}
      {...props}
    />
  );
}

export { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle };
`;

const INPUT_TSX = `import { cn } from "@workspace/ui/lib/utils";
import type { ComponentProps } from "react";

function Input({ className, type, ...props }: ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "flex h-9 w-full min-w-0 rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs outline-none transition-[color,box-shadow] file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
`;

const BADGE_TSX = `import { cn } from "@workspace/ui/lib/utils";
import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";

const badgeVariants = cva(
  "inline-flex w-fit shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors [&_svg:not([class*='size-'])]:size-3 [&_svg]:pointer-events-none",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary text-primary-foreground",
        secondary: "border-transparent bg-secondary text-secondary-foreground",
        outline: "border-border text-foreground",
        destructive: "border-transparent bg-destructive text-white",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

function Badge({
  className,
  variant,
  ...props
}: ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return (
    <span
      data-slot="badge"
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  );
}

export { Badge, badgeVariants };
`;

const PLAIN_CSS = `:root {
  color-scheme: light dark;
  --bg: #fafafa;
  --fg: #18181b;
  --surface: #ffffff;
  --border: #e4e4e7;
  --muted: #71717a;
  --accent: #18181b;
  --accent-fg: #fafafa;
  --ok-bg: #ecfdf5;
  --ok-fg: #047857;
  --ok-border: #a7f3d0;
  --err-bg: #fef2f2;
  --err-fg: #b91c1c;
  --err-border: #fecaca;
  --radius: 10px;
}

@media (prefers-color-scheme: dark) {
  :root {
    --bg: #09090b;
    --fg: #fafafa;
    --surface: #18181b;
    --border: #27272a;
    --muted: #a1a1aa;
    --accent: #fafafa;
    --accent-fg: #09090b;
    --ok-bg: rgba(16, 185, 129, 0.14);
    --ok-fg: #6ee7b7;
    --ok-border: rgba(16, 185, 129, 0.3);
    --err-bg: rgba(239, 68, 68, 0.14);
    --err-fg: #fca5a5;
    --err-border: rgba(239, 68, 68, 0.3);
  }
}

*,
*::before,
*::after {
  box-sizing: border-box;
}

body {
  margin: 0;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  background-color: var(--bg);
  color: var(--fg);
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
}

.app-shell {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

.app-header {
  border-bottom: 1px solid var(--border);
  background-color: var(--surface);
}

.header-inner {
  width: 100%;
  max-width: 960px;
  margin: 0 auto;
  padding: 0.875rem 1.5rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 1.5rem;
}

.header-right {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.brand-link {
  color: var(--fg);
  text-decoration: none;
  font-size: 0.9375rem;
  font-weight: 600;
  letter-spacing: -0.01em;
}

.app-nav {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.app-nav a {
  color: var(--muted);
  text-decoration: none;
  font-size: 0.875rem;
  font-weight: 500;
}

.app-nav a:hover,
.app-nav a.active,
.app-nav a[aria-current="page"] {
  color: var(--fg);
}

.page-stack {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.page-title {
  margin: 0;
  font-size: 1.875rem;
  font-weight: 600;
  letter-spacing: -0.025em;
  line-height: 1.2;
}

.section-title {
  margin: 0;
  font-size: 1.125rem;
  font-weight: 600;
}

.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.form-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-top: 1rem;
}

.form-row .input {
  flex: 1;
}

.badge-group {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-top: 1rem;
}

.card-stack {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin-top: 1rem;
}

.item-title {
  margin: 0;
  font-size: 0.875rem;
  font-weight: 500;
}

.item-meta {
  margin: 0;
  color: var(--muted);
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 0.75rem;
}

.mt-sm {
  margin-top: 0.5rem;
}

.mt-md {
  margin-top: 1rem;
}

.app-main {
  width: 100%;
  max-width: 960px;
  margin: 0 auto;
  padding: 2rem 1.5rem;
  flex: 1;
}

.card {
  background-color: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 1.25rem;
}

.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 0.5rem 1rem;
  border: 1px solid transparent;
  border-radius: calc(var(--radius) - 4px);
  background-color: var(--accent);
  color: var(--accent-fg);
  font-size: 0.875rem;
  font-weight: 500;
  cursor: pointer;
}

.btn:hover {
  opacity: 0.9;
}

.btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.input {
  width: 100%;
  padding: 0.5rem 0.75rem;
  border: 1px solid var(--border);
  border-radius: calc(var(--radius) - 4px);
  background-color: transparent;
  color: var(--fg);
  font-size: 0.875rem;
}

.input:focus {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}

.badge {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.125rem 0.625rem;
  border: 1px solid var(--border);
  border-radius: 9999px;
  font-size: 0.75rem;
  font-weight: 500;
}

.badge-ok {
  background-color: var(--ok-bg);
  color: var(--ok-fg);
  border-color: var(--ok-border);
}

.badge-error {
  background-color: var(--err-bg);
  color: var(--err-fg);
  border-color: var(--err-border);
}

.stack-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 1rem;
}

.item-list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.item-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.75rem 1rem;
  border: 1px solid var(--border);
  border-radius: calc(var(--radius) - 4px);
  background-color: var(--surface);
}

.muted {
  color: var(--muted);
  font-size: 0.875rem;
}
`;

export const shadcnUiModule: ScaffoldModule = {
  id: "ui-shadcn",
  name: "UI System (packages/ui + shadcn/ui Base UI + Tailwind v4)",
  phase: "ui",
  when: (c) => c.shadcn === true,
  apply(ctx) {
    ctx.ensurePackage("packages/ui", {
      name: "@workspace/ui",
      version: "0.1.0",
      private: true,
      type: "module",
    });

    ctx.addExport("packages/ui", "./globals.css", "./src/styles/globals.css");
    ctx.addExport("packages/ui", "./lib/utils", "./src/lib/utils.ts");
    ctx.addExport("packages/ui", "./lib/*", "./src/lib/*.ts");
    ctx.addExport("packages/ui", "./hooks/*", "./src/hooks/*.ts");
    ctx.addExport("packages/ui", "./components/*", "./src/components/*.tsx");

    ctx.addDep("packages/ui", "@base-ui/react");
    ctx.addDep("packages/ui", "class-variance-authority");
    ctx.addDep("packages/ui", "clsx");
    ctx.addDep("packages/ui", "tailwind-merge");
    ctx.addDep("packages/ui", "lucide-react");

    ctx.addPeerDep("packages/ui", "react");
    ctx.addPeerDep("packages/ui", "react-dom");

    ctx.addDevDep("packages/ui", "react");
    ctx.addDevDep("packages/ui", "react-dom");
    ctx.addDevDep("packages/ui", "@types/react");
    ctx.addDevDep("packages/ui", "@types/react-dom");
    ctx.addDevDep("packages/ui", "tailwindcss");
    ctx.addDevDep("packages/ui", "tw-animate-css");
    ctx.addDevDep("packages/ui", "typescript");

    ctx.addScript("packages/ui", "typecheck", "tsc --noEmit");

    ctx.writeFile("packages/ui/tsconfig.json", `${JSON.stringify(UI_TSCONFIG, null, 2)}\n`);
    ctx.writeFile(
      "packages/ui/components.json",
      `${JSON.stringify(UI_COMPONENTS_JSON, null, 2)}\n`,
    );
    ctx.writeFile("apps/web/components.json", `${JSON.stringify(WEB_COMPONENTS_JSON, null, 2)}\n`);

    ctx.writeFile("packages/ui/src/styles/globals.css", GLOBALS_CSS);
    ctx.writeFile("packages/ui/src/lib/utils.ts", UTILS_TS);
    ctx.writeFile("packages/ui/src/components/button.tsx", BUTTON_TSX);
    ctx.writeFile("packages/ui/src/components/card.tsx", CARD_TSX);
    ctx.writeFile("packages/ui/src/components/input.tsx", INPUT_TSX);
    ctx.writeFile("packages/ui/src/components/badge.tsx", BADGE_TSX);

    ctx.addDep("apps/web", "@workspace/ui", "workspace:*");
    ctx.addDep("apps/web", "lucide-react");
    ctx.writeFile("apps/web/src/styles.css", '@import "@workspace/ui/globals.css";\n');
  },
};

export const plainCssUiModule: ScaffoldModule = {
  id: "ui-plain",
  name: "UI System (Plain CSS fallback)",
  phase: "ui",
  when: (c) => c.shadcn === false,
  apply(ctx) {
    ctx.writeFile("apps/web/src/styles.css", PLAIN_CSS);
  },
};
