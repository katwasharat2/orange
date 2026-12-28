import "server-only";

import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "@/generated/prisma/client";
import { readDatabaseUrl } from "@/lib/env";

declare global {
  var rowReadyPrisma: PrismaClient | undefined;
}

let productionClient: PrismaClient | undefined;

function createPrisma() {
  const adapter = new PrismaPg({
    connectionString: readDatabaseUrl(process.env),
  });
  return new PrismaClient({ adapter });
}

export function getPrisma() {
  if (process.env.NODE_ENV === "production") {
    return (productionClient ??= createPrisma());
  }

  return (globalThis.rowReadyPrisma ??= createPrisma());
}
