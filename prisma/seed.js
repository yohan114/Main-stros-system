const { PrismaClient } = require("@prisma/client");
const { PrismaBetterSqlite3 } = require("@prisma/adapter-better-sqlite3");
const crypto = require("crypto");
const path = require("path");

// Open SQLite database in the project root
const dbPath = "file:" + path.resolve("dev.db");
const adapter = new PrismaBetterSqlite3({
  url: dbPath,
});
const prisma = new PrismaClient({ adapter });

// Hashing functions (must match PBKDF2 parameters in auth.ts)
const ITERATIONS = 10000;
const KEY_LEN = 64;
const DIGEST = "sha512";

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.pbkdf2Sync(password, salt, ITERATIONS, KEY_LEN, DIGEST).toString("hex");
  return `${salt}:${hash}`;
}

async function main() {
  console.log("Seeding database at:", dbPath);

  // 1. Seed System Admin
  const adminUsername = "admin";
  const adminPassword = "admin123";
  const adminHash = hashPassword(adminPassword);

  const existingAdmin = await prisma.user.findUnique({
    where: { username: adminUsername }
  });

  if (!existingAdmin) {
    await prisma.user.create({
      data: {
        username: adminUsername,
        name: "System Admin",
        passwordHash: adminHash,
        role: "ADMIN"
      }
    });
    console.log(`Created default admin user: '${adminUsername}' with password '${adminPassword}'`);
  }

  // 2. Seed Head Office
  const hoUsername = "ho";
  const hoPassword = "ho123";
  const hoHash = hashPassword(hoPassword);

  const existingHO = await prisma.user.findUnique({
    where: { username: hoUsername }
  });

  if (!existingHO) {
    await prisma.user.create({
      data: {
        username: hoUsername,
        name: "Head Office Approver",
        passwordHash: hoHash,
        role: "HEADOFFICE"
      }
    });
    console.log(`Created default Head Office user: '${hoUsername}' with password '${hoPassword}'`);
  }

  // 3. Seed Storekeeper
  const skUsername = "sk";
  const skPassword = "sk123";
  const skHash = hashPassword(skPassword);

  const existingSK = await prisma.user.findUnique({
    where: { username: skUsername }
  });

  if (!existingSK) {
    await prisma.user.create({
      data: {
        username: skUsername,
        name: "Storekeeper One",
        passwordHash: skHash,
        role: "SK"
      }
    });
    console.log(`Created default Storekeeper user: '${skUsername}' with password '${skPassword}'`);
  }
}

main()
  .catch((e) => {
    console.error("Seeding failed:", e);
    process.exit(1);
  });
