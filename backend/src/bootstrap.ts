import { z } from "zod";
import db from "./config/database.js";

async function bootstrap() {
  const args = z
    .tuple([z.email().toLowerCase(), z.string().trim().min(1).max(120)])
    .safeParse(process.argv.slice(2));
  if (!args.success)
    throw Error(
      'Usage: npm run bootstrap -- verified-email "Organization name"',
    );
  const [email, name] = args.data;
  await db.$transaction(async (tx) => {
    await tx.$executeRaw`LOCK TABLE "OrganizationMembership" IN SHARE ROW EXCLUSIVE MODE`;
    if (await tx.organizationMembership.count({ where: { role: "ADMIN" } }))
      throw Error("An administrator already exists.");
    const user = await tx.user.findUnique({
      where: { email, emailVerified: true },
      select: { id: true },
    });
    if (!user) throw Error("Register and verify this email before setup.");
    await tx.organization.create({
      data: {
        name,
        memberships: { create: { userId: user.id, role: "ADMIN" } },
      },
    });
  });
  console.log(
    "First administrator created. Reload the app to open Administration.",
  );
}
bootstrap()
  .catch((e) => {
    console.error(
      e instanceof Error && e.constructor === Error
        ? e.message
        : "Setup failed. Check database connectivity and migrations.",
    );
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
