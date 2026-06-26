import { PrismaClient } from "@prisma/client";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import BetterSqlite3 from "better-sqlite3";
import path from "path";

const globalForPrisma = global as unknown as { prisma: PrismaClient };

const DB_PATH = (process.env.DATABASE_URL || "file:./dev.db").replace(/^file:/, "");
const resolvedPath = path.isAbsolute(DB_PATH) ? DB_PATH : path.join(process.cwd(), DB_PATH);

// Apply schema migrations for any new columns before Prisma connects.
// SQLite does not support IF NOT EXISTS in ALTER TABLE, so we check PRAGMA first.
function runMigrations() {
  try {
    const db = new BetterSqlite3(resolvedPath);
    db.pragma("journal_mode = WAL");

    const mediaFileCols = (db.prepare("PRAGMA table_info(MediaFile)").all() as { name: string }[]).map(
      (c) => c.name
    );

    if (mediaFileCols.length > 0) {
      if (!mediaFileCols.includes("thumbnailUrl")) {
        db.exec("ALTER TABLE MediaFile ADD COLUMN thumbnailUrl TEXT");
      }
      if (!mediaFileCols.includes("fileSize")) {
        db.exec("ALTER TABLE MediaFile ADD COLUMN fileSize INTEGER");
      }
      if (!mediaFileCols.includes("originalSize")) {
        db.exec("ALTER TABLE MediaFile ADD COLUMN originalSize INTEGER");
      }
    }

    // MachineRequest new columns for site confirmation phase
    try {
      const requestCols = (db.prepare("PRAGMA table_info(MachineRequest)").all() as { name: string }[]).map(
        (c) => c.name
      );
      if (requestCols.length > 0) {
        if (!requestCols.includes("siteConfirmedDate")) {
          db.exec("ALTER TABLE MachineRequest ADD COLUMN siteConfirmedDate DATETIME");
        }
        if (!requestCols.includes("siteConfirmNotes")) {
          db.exec("ALTER TABLE MachineRequest ADD COLUMN siteConfirmNotes TEXT");
        }
        if (!requestCols.includes("siteConfirmedBy")) {
          db.exec("ALTER TABLE MachineRequest ADD COLUMN siteConfirmedBy TEXT");
        }
      }
    } catch {
      // MachineRequest table may not exist yet on first run
    }

    db.close();
  } catch {
    // DB may not exist yet on first run — prisma db push will create it with the full schema
  }
}

if (typeof window === "undefined") {
  runMigrations();
}

const adapter = new PrismaBetterSqlite3({
  url: `file:${resolvedPath}`,
});

export const prisma =
  globalForPrisma.prisma ||
  new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
