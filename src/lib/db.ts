import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  sqliteWalInitialized?: boolean;
};

function resolveRuntimeDatabaseUrl(): string | undefined {
  const candidates = [
    process.env.DATABASE_URL_POOLED,
    process.env.POSTGRES_PRISMA_URL,
    process.env.DATABASE_URL,
  ];
  const raw = candidates.find(
    (u): u is string =>
      typeof u === "string" &&
      (u.startsWith("postgres://") || u.startsWith("postgresql://")),
  );
  if (!raw) return undefined;

  try {
    const parsed = new URL(raw);
    if (!parsed.searchParams.has("connection_limit")) {
      parsed.searchParams.set("connection_limit", "1");
    }
    if (!parsed.searchParams.has("pool_timeout")) {
      parsed.searchParams.set("pool_timeout", "20");
    }
    return parsed.toString();
  } catch {
    return raw;
  }
}

const runtimeUrl = resolveRuntimeDatabaseUrl();

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    ...(runtimeUrl ? { datasourceUrl: runtimeUrl } : {}),
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

globalForPrisma.prisma = prisma;

export async function ensureSqliteWal(): Promise<void> {
  const url = process.env.DATABASE_URL ?? "";
  if (!url.startsWith("file:")) {
    globalForPrisma.sqliteWalInitialized = true;
    return;
  }
  if (globalForPrisma.sqliteWalInitialized) return;
  try {
    await prisma.$queryRawUnsafe("PRAGMA journal_mode = WAL;");
    await prisma.$queryRawUnsafe("PRAGMA busy_timeout = 5000;");
    globalForPrisma.sqliteWalInitialized = true;
  } catch {
    // Ignore if datasource is unavailable or non-SQLite
  }
}
