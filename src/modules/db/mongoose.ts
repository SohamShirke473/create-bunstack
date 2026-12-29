import type { ScaffoldModule } from "../../core/types.ts";

export const mongooseDbModule: ScaffoldModule = {
  id: "db-mongoose",
  name: "Database (MongoDB + Mongoose)",
  phase: "db",
  when: (c) => c.database === "mongodb" && c.orm === "mongoose",
  apply(ctx) {
    const dbName = ctx.config.projectName.replaceAll("-", "_");

    ctx.ensurePackage("packages/db", {
      name: "@workspace/db",
      version: "0.1.0",
      private: true,
      type: "module",
      exports: {
        ".": "./src/index.ts",
        "./models": "./src/models/index.ts",
      },
    });

    ctx.addDep("packages/db", "mongoose");
    ctx.addDep("packages/db", "@workspace/shared", "workspace:*");

    ctx.addDevDep("packages/db", "typescript");
    ctx.addDevDep("packages/db", "@types/bun");

    ctx.addScript("packages/db", "typecheck", "tsc --noEmit");

    ctx.addEnvVar({
      key: "DATABASE_URL",
      defaultValue: `mongodb://localhost:27017/${dbName}`,
      scope: "api",
      required: true,
      comment: "MongoDB connection string",
    });
    ctx.addTurboGlobalEnv("DATABASE_URL");

    ctx.writeFile(
      "packages/db/tsconfig.json",
      `${JSON.stringify(
        {
          extends: "../../tsconfig.base.json",
          compilerOptions: {
            types: ["bun"],
          },
          include: ["src"],
        },
        null,
        2,
      )}\n`,
    );

    ctx.writeFile(
      "packages/db/src/client.ts",
      `import mongoose from "mongoose";

let cachedPromise: Promise<typeof mongoose> | null = null;

export async function connectDb(uri?: string): Promise<typeof mongoose> {
  if (mongoose.connection.readyState === 1) {
    return mongoose;
  }

  const rawEnv =
    (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};
  const connectionUri = uri ?? rawEnv.DATABASE_URL ?? "";
  if (connectionUri.length === 0) {
    throw new Error("DATABASE_URL is not configured.");
  }

  if (!cachedPromise) {
    cachedPromise = mongoose.connect(connectionUri).catch((err) => {
      cachedPromise = null;
      throw err;
    });
  }

  return cachedPromise;
}

export async function disconnectDb(): Promise<void> {
  cachedPromise = null;
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

export async function getMongoClient() {
  const instance = await connectDb();
  return instance.connection.getClient();
}

export { mongoose };
`,
    );

    ctx.writeFile(
      "packages/db/src/models/item.ts",
      `import mongoose, { type Model, Schema } from "mongoose";

export interface ItemDocument {
  title: string;
  completed: boolean;
  createdAt: Date;
}

const itemSchema = new Schema<ItemDocument>(
  {
    title: { type: String, required: true, trim: true },
    completed: { type: Boolean, default: false },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  },
);

export const ItemModel: Model<ItemDocument> =
  (mongoose.models.Item as Model<ItemDocument> | undefined) ??
  mongoose.model<ItemDocument>("Item", itemSchema);
`,
    );

    ctx.writeFile(
      "packages/db/src/models/index.ts",
      `export type { ItemDocument } from "./item";
export { ItemModel } from "./item";
`,
    );

    ctx.writeFile(
      "packages/db/src/index.ts",
      `import type { CreateItemInput, Item } from "@workspace/shared";
import { connectDb, disconnectDb, getMongoClient, mongoose } from "./client";
import { type ItemDocument, ItemModel } from "./models";

export { connectDb, disconnectDb, getMongoClient, type ItemDocument, ItemModel, mongoose };

export async function closeDb(): Promise<void> {
  await disconnectDb();
}

export async function checkDbHealth(): Promise<{
  status: "connected" | "disconnected";
  latencyMs: number;
  error?: string;
}> {
  const start = performance.now();
  try {
    await connectDb();
    const db = mongoose.connection.db;
    if (!db) {
      throw new Error("MongoDB database handle is unavailable.");
    }
    await db.admin().ping();
    return {
      status: "connected",
      latencyMs: Math.round(performance.now() - start),
    };
  } catch (err) {
    return {
      status: "disconnected",
      latencyMs: Math.round(performance.now() - start),
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function listItems(): Promise<Item[]> {
  await connectDb();
  const docs = await ItemModel.find().sort({ createdAt: -1 }).lean();
  return docs.map((doc) => ({
    id: doc._id.toString(),
    title: doc.title,
    completed: doc.completed,
    createdAt: doc.createdAt.toISOString(),
  }));
}

export async function createItem(input: CreateItemInput): Promise<Item> {
  await connectDb();
  const doc = await ItemModel.create({
    title: input.title,
  });
  return {
    id: doc._id.toString(),
    title: doc.title,
    completed: doc.completed,
    createdAt: doc.createdAt.toISOString(),
  };
}
`,
    );
  },
};
