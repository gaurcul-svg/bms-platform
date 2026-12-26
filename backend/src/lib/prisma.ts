import { PrismaClient } from "@prisma/client";

// Free-tier Postgres caps total connections low, and Prisma's own pool
// defaults scale with CPU count rather than that ceiling. Pin it explicitly
// so a burst of concurrent queries (e.g. the BACnet gateway's poll sweep)
// degrades to queuing instead of exhausting the pool and starving unrelated
// requests like login.
function withPoolParams(url: string | undefined): string | undefined {
  if (!url) return url;
  const separator = url.includes("?") ? "&" : "?";
  return `${url}${separator}connection_limit=15&pool_timeout=20`;
}

export const prisma = new PrismaClient({
  datasources: { db: { url: withPoolParams(process.env.DATABASE_URL) } },
});
