import "./load-env";
import { PrismaClient } from "@prisma/client";

/*
  Demo step 9, for real: change one decision directly in PostgreSQL, the way
  someone with database access would — no API, no audit entry. Then open the
  Bureau Head's audit page and press "Verify the chain".
*/

async function main() {
  const prisma = new PrismaClient();
  const row = await prisma.auditLog.findFirst({ where: { action: { in: ["DECISION_RECORDED", "APPLICATION_RETURNED"] } }, orderBy: { seq: "desc" } });
  if (!row) throw new Error("No decision or return in the audit log yet");
  await prisma.$executeRaw`UPDATE audit_logs SET "after" = jsonb_set("after", '{reason}', '"Edited quietly after the fact"'::jsonb) WHERE seq = ${row.seq}`;
  console.log(`Edited audit entry #${row.seq} (${row.action}) directly in the database.`);
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
