// Generates the Prisma client after `pnpm install` and `pnpm db:migrate`, so the API's database
// code always matches prisma/schema.prisma. Without it, `pnpm dev` fails with "@prisma/client has no
// exported member PrismaClient".
// Never fails the install: the Docker build installs before the schema is copied in, and on Windows
// a running API locks the client files (EPERM).
const { existsSync } = require("node:fs");
const { execSync } = require("node:child_process");
const { join } = require("node:path");

const schema = join(__dirname, "..", "prisma", "schema.prisma");
if (!existsSync(schema)) process.exit(0);

try {
  execSync("prisma generate", { cwd: join(__dirname, ".."), stdio: "inherit" });
} catch {
  console.warn(
    "\n[flowpilot] Could not generate the Prisma client (is the API or worker still running? On Windows they lock it).\n" +
      "            Stop `pnpm dev` and `pnpm dev:worker`, then run: pnpm --filter @flowpilot/api db:generate\n",
  );
}
