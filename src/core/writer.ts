import { mkdir, readdir } from "node:fs/promises";
import { dirname, isAbsolute, relative, resolve } from "node:path";

export interface WriteVirtualFsOptions {
  overwrite?: boolean;
}

async function isDirectoryNonEmpty(dir: string): Promise<boolean> {
  try {
    const entries = await readdir(dir);
    return entries.length > 0;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      return false;
    }
    throw err;
  }
}

export async function writeVirtualFs(
  targetDir: string,
  files: Map<string, string>,
  options?: WriteVirtualFsOptions,
): Promise<string[]> {
  const absTarget = resolve(targetDir);
  const overwrite = options?.overwrite ?? false;

  if (!overwrite && (await isDirectoryNonEmpty(absTarget))) {
    throw new Error(
      `Target directory "${absTarget}" is not empty. Choose an empty directory or pass --overwrite.`,
    );
  }

  await mkdir(absTarget, { recursive: true });

  const written: string[] = [];
  for (const [relPath, content] of files) {
    const fullPath = resolve(absTarget, relPath);
    const rel = relative(absTarget, fullPath);
    if (rel.startsWith("..") || isAbsolute(rel)) {
      throw new Error(`Refusing to write outside target directory: "${relPath}".`);
    }
    await mkdir(dirname(fullPath), { recursive: true });
    await Bun.write(fullPath, content);
    written.push(relPath);
  }

  return written;
}
