import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import "dotenv/config";

const databaseUrl = process.env.DATABASE_URL || "file:./prisma/dev.db";

if (!databaseUrl.startsWith("file:")) {
  throw new Error("Only SQLite file URLs are supported for local bootstrap.");
}

const rawPath = databaseUrl.slice("file:".length);
const dbPath =
  path.isAbsolute(rawPath) || /^[a-zA-Z]:\//.test(rawPath) || /^[a-zA-Z]:\\/.test(rawPath)
    ? rawPath
    : path.resolve(process.cwd(), rawPath);

fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const db = new Database(dbPath);
db.pragma("foreign_keys = ON");

db.exec(`
CREATE TABLE IF NOT EXISTS "Lead" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "dedupeKey" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "municipality" TEXT NOT NULL,
  "canton" TEXT NOT NULL DEFAULT 'Zurich',
  "address" TEXT,
  "stage" TEXT NOT NULL,
  "summary" TEXT NOT NULL,
  "leadScore" INTEGER NOT NULL,
  "primarySourceCount" INTEGER NOT NULL DEFAULT 0,
  "constructionManagementStatus" TEXT NOT NULL DEFAULT 'unknown',
  "discoveredAt" DATETIME,
  "firstSeenAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastRefreshedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS "Lead_dedupeKey_key" ON "Lead"("dedupeKey");

CREATE TABLE IF NOT EXISTS "Stakeholder" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "leadId" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "organization" TEXT,
  "normalizedRole" TEXT NOT NULL,
  "originalRole" TEXT,
  "isConstructionManagement" BOOLEAN NOT NULL DEFAULT false,
  "confidence" REAL NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Stakeholder_leadId_fkey"
    FOREIGN KEY ("leadId") REFERENCES "Lead"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "Stakeholder_leadId_idx" ON "Stakeholder"("leadId");

CREATE TABLE IF NOT EXISTS "Citation" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "leadId" TEXT NOT NULL,
  "url" TEXT NOT NULL,
  "canonicalUrl" TEXT NOT NULL,
  "domain" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "accessedAt" DATETIME NOT NULL,
  "publishedAt" DATETIME,
  "supportedFields" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Citation_leadId_fkey"
    FOREIGN KEY ("leadId") REFERENCES "Lead"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "Citation_leadId_canonicalUrl_key" ON "Citation"("leadId", "canonicalUrl");
CREATE INDEX IF NOT EXISTS "Citation_leadId_idx" ON "Citation"("leadId");

CREATE TABLE IF NOT EXISTS "StakeholderCitation" (
  "stakeholderId" TEXT NOT NULL,
  "citationId" TEXT NOT NULL,
  PRIMARY KEY ("stakeholderId", "citationId"),
  CONSTRAINT "StakeholderCitation_stakeholderId_fkey"
    FOREIGN KEY ("stakeholderId") REFERENCES "Stakeholder"("id")
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "StakeholderCitation_citationId_fkey"
    FOREIGN KEY ("citationId") REFERENCES "Citation"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "ResearchRun" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "scope" TEXT NOT NULL,
  "promptVersion" TEXT NOT NULL,
  "model" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "errorMessage" TEXT,
  "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" DATETIME,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "ResearchRunLead" (
  "runId" TEXT NOT NULL,
  "leadId" TEXT NOT NULL,
  PRIMARY KEY ("runId", "leadId"),
  CONSTRAINT "ResearchRunLead_runId_fkey"
    FOREIGN KEY ("runId") REFERENCES "ResearchRun"("id")
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ResearchRunLead_leadId_fkey"
    FOREIGN KEY ("leadId") REFERENCES "Lead"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);
`);

db.close();
console.log(`SQLite schema is ready at ${dbPath}`);
