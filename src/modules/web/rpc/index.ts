import type { ScaffoldModule } from "../../../core/types.ts";
import { elysiaEdenModule } from "./elysia-eden.ts";
import { honoRpcModule } from "./hono-rpc.ts";

export { elysiaEdenModule, honoRpcModule };

export const rpcModules: ScaffoldModule[] = [honoRpcModule, elysiaEdenModule];
