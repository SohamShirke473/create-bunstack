import type { ProjectContext } from "../../../core/context.ts";
import type { ScaffoldModule } from "../../../core/types.ts";

function buildElysiaClientFile(): string {
  return `import { treaty } from "@elysiajs/eden";
import type { App } from "@workspace/api/types";
import type { CreateItemInput, HealthResponse, Item } from "@workspace/shared";
import { getApiOrigin } from "../env";

export const apiClient = treaty<App>(getApiOrigin(), {
  fetch: {
    credentials: "include",
  },
});

function isHealthResponse(value: unknown): value is HealthResponse {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    typeof record.status === "string" &&
    typeof record.timestamp === "string" &&
    typeof record.database === "object" &&
    record.database !== null
  );
}

function extractErrorMessage(
  error: { status: unknown; value: unknown } | null,
  fallback: string,
): string {
  if (!error) {
    return fallback;
  }
  if (typeof error.value === "object" && error.value !== null && "error" in error.value) {
    const message = (error.value as Record<string, unknown>).error;
    if (typeof message === "string" && message.length > 0) {
      return message;
    }
  }
  if (typeof error.value === "string" && error.value.length > 0) {
    return error.value;
  }
  return \`\${fallback} (status \${String(error.status)})\`;
}

export async function fetchHealth(): Promise<HealthResponse> {
  const { data, error } = await apiClient.api.health.get();
  if (data) {
    if ("error" in data) {
      throw new Error(data.error);
    }
    return data;
  }
  if (error && isHealthResponse(error.value)) {
    return error.value;
  }
  throw new Error(extractErrorMessage(error, "Health check failed"));
}

export async function fetchItems(): Promise<Item[]> {
  const { data, error } = await apiClient.api.items.get();
  if (error || !data) {
    throw new Error(extractErrorMessage(error, "Failed to fetch items"));
  }
  if ("error" in data) {
    throw new Error(data.error);
  }
  return data.items;
}

export async function createItemRequest(input: CreateItemInput): Promise<Item> {
  const { data, error } = await apiClient.api.items.post(input);
  if (error || !data) {
    throw new Error(extractErrorMessage(error, "Failed to create item"));
  }
  if ("error" in data) {
    throw new Error(data.error);
  }
  return data.item;
}
`;
}

export const elysiaEdenModule: ScaffoldModule = {
  id: "web-rpc-elysia",
  name: "RPC Client (Elysia Eden Treaty)",
  phase: "web",
  when: (c) => c.api === "elysia",
  apply(ctx: ProjectContext): void {
    ctx.addDep("apps/web", "@elysiajs/eden");
    ctx.writeFile("apps/web/src/lib/api.ts", buildElysiaClientFile());
  },
};
