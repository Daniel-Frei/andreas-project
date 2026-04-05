import path from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_SQLITE_URL = "file:./prisma/dev.db";
const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

function toPosixPath(value: string) {
  return value.replace(/\\/g, "/");
}

export function resolveSqliteDatabasePath(databaseUrl = process.env.DATABASE_URL || DEFAULT_SQLITE_URL) {
  if (!databaseUrl.startsWith("file:")) {
    throw new Error("Only SQLite file URLs are supported.");
  }

  const rawPath = databaseUrl.slice("file:".length);

  if (!rawPath) {
    throw new Error("DATABASE_URL is missing a SQLite file path.");
  }

  if (rawPath === ":memory:") {
    return rawPath;
  }

  const isAbsolutePath =
    path.isAbsolute(rawPath) || /^[a-zA-Z]:\//.test(rawPath) || /^[a-zA-Z]:\\/.test(rawPath);

  return isAbsolutePath ? rawPath : path.resolve(PROJECT_ROOT, rawPath);
}

export function resolveSqliteDatabaseUrl(databaseUrl = process.env.DATABASE_URL || DEFAULT_SQLITE_URL) {
  const resolvedPath = resolveSqliteDatabasePath(databaseUrl);

  if (resolvedPath === ":memory:") {
    return "file::memory:";
  }

  const normalizedPath = toPosixPath(resolvedPath);
  return `file:${normalizedPath}`;
}
