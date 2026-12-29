import type { ProjectContext } from "../../../core/context.ts";
import type { ScaffoldModule } from "../../../core/types.ts";

function buildHonoClientFile(): string {
  return `import type { AppType } from "@workspace/api/types";
import type { CreateItemInput, HealthResponse, Item } from "@workspace/shared";
import { hc } from "hono/client";
import { getApiBaseUrl } from "../env";

export const apiClient = hc<AppType>(getApiBaseUrl(), {
  init: {
    credentials: "include",
  },
});

async function readErrorMessage(
  res: Pick<Response, "headers" | "json">,
  fallback: string,
): Promise<string> {
  const contentType = res.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    try {
      const body = (await res.json()) as unknown;
      if (
        typeof body === "object" &&
        body !== null &&
        "error" in body &&
        typeof (body as Record<string, unknown>).error === "string"
      ) {
        return (body as { error: string }).error;
      }
    } catch {
      // Fall through to status-based fallback
    }
  }
  return fallback;
}

export async function fetchHealth(): Promise<HealthResponse> {
  const res = await apiClient.api.health.$get();
  if (!res.ok && res.status !== 503) {
    throw new Error(await readErrorMessage(res, \`Health check failed with status \${res.status}\`));
  }
  const contentType = res.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    throw new Error(\`Health check returned non-JSON response (status \${res.status})\`);
  }
  return (await res.json()) as HealthResponse;
}

export async function fetchItems(): Promise<Item[]> {
  const res = await apiClient.api.items.$get();
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, \`Failed to fetch items (status \${res.status})\`));
  }
  const data = (await res.json()) as { items: Item[] };
  return data.items;
}

export async function createItemRequest(input: CreateItemInput): Promise<Item> {
  const res = await apiClient.api.items.$post({ json: input });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, \`Failed to create item (status \${res.status})\`));
  }
  const data = (await res.json()) as { item: Item };
  return data.item;
}
`;
}

export const honoRpcModule: ScaffoldModule = {
  id: "web-rpc-hono",
  name: "RPC Client (Hono RPC)",
  phase: "web",
  when: (c) => c.api === "hono",
  apply(ctx: ProjectContext): void {
    ctx.addDep("apps/web", "hono");
    ctx.writeFile("apps/web/src/lib/api.ts", buildHonoClientFile());
  },
};
