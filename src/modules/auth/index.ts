import type { ScaffoldModule } from "../../core/types.ts";
import { betterAuthModule } from "./better-auth.ts";
import { clerkAuthModule } from "./clerk.ts";

export { betterAuthModule, clerkAuthModule };

export const authModules: ScaffoldModule[] = [betterAuthModule, clerkAuthModule];
