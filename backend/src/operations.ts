import db from "./config/database.js";
import type { Prisma } from "../generated/prisma/client.js";
import { sendEmail } from "./config/email.js";
type Tx = Prisma.TransactionClient;
type Category = "bookingConfirmations" | "queueReminders" | "branchAlerts";
export const manilaDate = (date: Date) =>
  new Date(+date + 28800000).toISOString().slice(0, 10);
export const midnight = (date: string) => new Date(date + "T00:00:00+08:00");
export function deadlines(
  time: Date,
  branch: { cancelMinutes: number; graceMinutes: number },
) {
  return {
    cancelUntil: new Date(+time - branch.cancelMinutes * 60000),
    checkInUntil: new Date(
      Math.min(
        +time + branch.graceMinutes * 60000,
        +midnight(manilaDate(time)) + 86400000 - 1,
      ),
    ),
  };
}
export async function notify(
  tx: Tx,
  where: Prisma.UserWhereInput,
  category: Category,
  title: string,
  message: string,
) {
  const users = await tx.user.findMany({
    where: { ...where, emailVerified: true, [category]: true },
    select: { id: true },
  });
  if (users.length)
    await tx.notice.createMany({
      data: users.map(({ id }) => ({ userId: id, category, title, message })),
    });
}

// Lock in the same order as check-in, then recheck eligibility after acquiring the lock.
async function expireVisits() {
  const due = await db.$queryRaw<{ id: string }[]>`
 SELECT DISTINCT b.id FROM "Branch" b JOIN "BranchService" s ON s."branchId"=b.id
 JOIN "Booking" v ON v."branchServiceId"=s.id
 WHERE v.status='CONFIRMED' AND NOT EXISTS(SELECT 1 FROM "QueueEntry" q WHERE q."bookingId"=v.id)
 AND (v."scheduledAt" + b."graceMinutes"*interval '1 minute' < now() AT TIME ZONE 'UTC'
 OR v."scheduledAt" < date_trunc('day', now() AT TIME ZONE 'Asia/Manila')-interval '8 hours') LIMIT 50`;
  for (const { id } of due)
    await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Branch" WHERE id=${id} FOR UPDATE`;
      const branch = await tx.branch.findUnique({ where: { id } });
      if (!branch) return;
      await tx.booking.updateMany({
        where: {
          status: "CONFIRMED",
          queueEntry: null,
          branchService: { branchId: id },
          scheduledAt: {
            lt: new Date(
              Math.max(
                Date.now() - branch.graceMinutes * 60000,
                +midnight(manilaDate(new Date())),
              ),
            ),
          },
        },
        data: { status: "MISSED" },
      });
    });
}
const escapeHtml = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
async function deliver() {
  if (!process.env.RESEND_API_KEY || !process.env.RESEND_FROM) return;
  const pending = await db.notice.findMany({
    where: { sendAfter: { lte: new Date() } },
    orderBy: { createdAt: "asc" },
    take: 20,
    include: {
      user: {
        select: {
          email: true,
          bookingConfirmations: true,
          branchAlerts: true,
          queueReminders: true,
        },
      },
    },
  });
  for (const n of pending) {
    const claim = await db.notice.updateMany({
      where: { id: n.id, sendAfter: n.sendAfter },
      data: {
        sendAfter: new Date(Date.now() + 120000),
        attempts: { increment: 1 },
      },
    });
    if (!claim.count) continue;
    let next: Date | null = null;
    try {
      if (
        n.user[n.category as Category] &&
        (n.category !== "queueReminders" ||
          Date.now() - Number(n.createdAt) < 300000)
      ) {
        await sendEmail({
          to: n.user.email,
          subject: n.title,
          html: "<p>" + escapeHtml(n.message) + "</p>",
          idempotencyKey: n.id,
        });
      }
    } catch {
      if (n.attempts < 4) next = new Date(Date.now() + 30000 * 2 ** n.attempts);
      console.error("Notification delivery failed", n.id);
    }
    await db.notice.update({ where: { id: n.id }, data: { sendAfter: next } });
  }
}
export async function pruneExpiredAuth() {
  const now = new Date();
  await Promise.all([
    db.session.deleteMany({ where: { expiresAt: { lte: now } } }),
    db.accountToken.deleteMany({ where: { expiresAt: { lte: now } } }),
  ]);
}
export function startOperations() {
  let sending = false,
    expiring = false,
    pruning = false,
    lastPruned = Date.now();
  setInterval(() => {
    if (!expiring) {
      expiring = true;
      void expireVisits()
        .catch(() => console.error("Could not update missed visits."))
        .finally(() => {
          expiring = false;
        });
    }
    if (!sending) {
      sending = true;
      void deliver()
        .catch(() => console.error("Could not process notifications."))
        .finally(() => {
          sending = false;
        });
    }
    if (!pruning && Date.now() - lastPruned >= 600000) {
      pruning = true;
      lastPruned = Date.now();
      void pruneExpiredAuth()
        .catch(() =>
          console.error("Could not prune expired sessions and tokens."),
        )
        .finally(() => {
          pruning = false;
        });
    }
  }, 3000).unref();
}
