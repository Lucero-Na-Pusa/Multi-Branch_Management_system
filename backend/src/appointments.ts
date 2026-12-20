import { notify, deadlines, midnight } from "./operations.js";
import { Router } from "express";
import { z } from "zod";
import db from "./config/database.js";
import type { Prisma } from "../generated/prisma/client.js";

export const appointments = Router();
const minute = 60000;
const day = 1440 * minute;
const localDate = (d: Date) =>
  new Date(+d + 480 * minute).toISOString().slice(0, 10);
const weekdays = [
  "SUNDAY",
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
] as const;
export const weekdayOf = (date: string) => weekdays[new Date(date).getUTCDay()];
const input = z.strictObject({
  branchServiceId: z.string().min(1).max(128),
  date: z.iso.date(),
});
export const openingTime = (date: string, time: string) =>
  Date.parse(date + "T" + time + ":00+08:00");
type Tx = Prisma.TransactionClient;
export async function lockBranch(tx: Tx, id: string) {
  await tx.$queryRaw`SELECT id FROM "Branch" WHERE id=${id} FOR UPDATE`;
}
async function slots(tx: Tx, uid: string, id: string, date: string) {
  const start = openingTime(date, "00:00");
  if (date < localDate(new Date()) || start > Date.now() + 90 * day) return [];
  const offer = await tx.branchService.findUniqueOrThrow({
    where: { id, isActive: true },
    include: { service: true, branch: { include: { operatingHours: true } } },
  });
  const duration = offer.durationMinutes * minute;
  if (
    offer.service.organizationId !== offer.branch.organizationId ||
    offer.branch.closedDates.includes(date) ||
    duration <= 0
  )
    return [];
  const busy = await tx.booking.findMany({
    where: {
      status: { in: ["PENDING", "CONFIRMED"] },
      scheduledAt: { gte: new Date(start - day), lt: new Date(start + day) },
      OR: [
        { customerId: uid },
        { branchService: { branchId: offer.branchId } },
      ],
    },
    select: {
      scheduledAt: true,
      branchService: { select: { durationMinutes: true } },
    },
  });
  const times = new Set<string>();
  for (const h of offer.branch.operatingHours) {
    if (h.weekday !== weekdayOf(date)) continue;
    const close = openingTime(date, h.closesAt);
    for (
      let t = openingTime(date, h.opensAt);
      t + duration <= close;
      t += duration
    ) {
      if (
        t > Date.now() &&
        !busy.some(
          (b) =>
            +b.scheduledAt < t + duration &&
            +b.scheduledAt + b.branchService.durationMinutes * minute > t,
        )
      )
        times.add(new Date(t).toISOString());
    }
  }
  return [...times].sort();
}
appointments.get("/slots", async (req, res) => {
  const { date, branchServiceId } = input.parse(req.query);
  res.json(await slots(db, res.locals.uid, branchServiceId, date));
});
appointments.post("/bookings", async (req, res) => {
  const { branchServiceId, scheduledAt } = input
    .omit({ date: true })
    .extend({ scheduledAt: z.iso.datetime() })
    .parse(req.body);
  const customerId: string = res.locals.uid;
  const time = new Date(scheduledAt);
  const booking = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id=${customerId} FOR UPDATE`;
    const offer = await tx.branchService.findUniqueOrThrow({
      where: { id: branchServiceId },
    });
    await lockBranch(tx, offer.branchId);
    if (
      !(await slots(tx, customerId, branchServiceId, localDate(time))).includes(
        time.toISOString(),
      )
    )
      return null;
    const created = await tx.booking.create({
      data: {
        customerId,
        branchServiceId,
        scheduledAt: time,
        status: "CONFIRMED",
      },
    });
    const details = await tx.branchService.findUniqueOrThrow({
      where: { id: branchServiceId },
      include: { branch: true, service: true },
    });
    const when = time.toLocaleString("en-PH", {
      timeZone: "Asia/Manila",
      dateStyle: "medium",
      timeStyle: "short",
    });
    await notify(
      tx,
      { id: customerId },
      "bookingConfirmations",
      "Booking confirmed",
      details.service.name +
        " at " +
        details.branch.name +
        " on " +
        when +
        " (Manila).",
    );
    return created;
  });
  if (!booking) {
    res
      .status(409)
      .json({ error: "That time is unavailable. Choose another time." });
    return;
  }
  res.status(201).json(booking);
});
appointments.get("/bookings", async (_req, res) => {
  const visits = await db.booking.findMany({
    where: { customerId: res.locals.uid },
    orderBy: { scheduledAt: "desc" },
    select: {
      id: true,
      status: true,
      scheduledAt: true,
      branchServiceId: true,
      branchService: {
        select: {
          branch: {
            select: { name: true, cancelMinutes: true, graceMinutes: true },
          },
          service: { select: { name: true } },
        },
      },
      queueEntry: {
        select: { branchId: true, queueNumber: true, status: true },
      },
    },
  });

  // Expose a count only. Other customers and their tickets stay private.
  res.json(
    await Promise.all(
      visits.map(async (record) => {
        const visit = {
          ...record,
          ...deadlines(record.scheduledAt, record.branchService.branch),
        };
        const entry = visit.queueEntry;
        if (entry?.status !== "WAITING") return visit;
        const ahead = await db.queueEntry.count({
          where: {
            branchId: entry.branchId,
            OR: [
              { status: "SERVING" },
              { status: "WAITING", queueNumber: { lt: entry.queueNumber } },
            ],
          },
        });
        return { ...visit, ahead };
      }),
    ),
  );
});
appointments.post("/bookings/:id/:action", async (req, res) => {
  const { id, action } = z
    .object({ id: z.string(), action: z.enum(["cancel", "check-in"]) })
    .parse(req.params);
  const customerId: string = res.locals.uid;
  const result = await db.$transaction(async (tx) => {
    const where = { id, customerId };
    const original = await tx.booking.findUniqueOrThrow({
      where,
      include: { branchService: true },
    });
    const branchId = original.branchService.branchId;
    await lockBranch(tx, branchId);
    const b = await tx.booking.findUniqueOrThrow({
      where,
      include: { queueEntry: true },
    });
    if (
      b.status !== "CONFIRMED" ||
      (b.queueEntry && b.queueEntry.status !== "WAITING")
    )
      return false;
    const policy = await tx.branch.findUniqueOrThrow({
      where: { id: branchId },
    });
    const limits = deadlines(b.scheduledAt, policy);
    if (action === "cancel") {
      if (Date.now() >= +limits.cancelUntil)
        return "The cancellation deadline has passed.";
      if (b.queueEntry)
        await tx.queueEntry.update({
          where: { id: b.queueEntry.id },
          data: { status: "CANCELLED" },
        });
      await tx.booking.update({ where, data: { status: "CANCELLED" } });
    } else {
      if (Date.now() > +limits.checkInUntil)
        return "The check-in deadline has passed.";
      if (b.queueEntry || localDate(b.scheduledAt) !== localDate(new Date()))
        return false;
      const branch = await tx.branch.update({
        where: { id: branchId },
        data: { nextQueueNumber: { increment: 1 } },
      });
      await tx.queueEntry.create({
        data: {
          bookingId: id,
          branchId,
          branchServiceId: b.branchServiceId,
          customerId,
          queueNumber: branch.nextQueueNumber - 1,
        },
      });
      await notify(
        tx,
        { id: customerId },
        "queueReminders",
        "Queue reminder",
        branch.name +
          " · Ticket #" +
          (branch.nextQueueNumber - 1) +
          " is waiting. Stay nearby and check Appointments for your turn.",
      );
    }
    return true;
  });
  if (typeof result === "string") {
    res.status(409).json({ error: result });
    return;
  }
  if (!result) {
    res.status(409).json({
      error:
        "Check in on the appointment date. Finished or active visits cannot be changed.",
    });
    return;
  }
  res.json({ ok: true });
});
const staff = (uid: string) => ({
  staffAssignments: { some: { userId: uid } },
  organization: {
    memberships: { some: { userId: uid, role: "STAFF" as const } },
  },
});

const walkInInput = z.strictObject({
  branchServiceId: z.string().min(1).max(128),
  name: z.string().trim().min(1).max(80),
  contact: z.string().trim().max(30).optional(),
});

appointments.post("/queue/:id/walk-ins", async (req, res) => {
  const { branchServiceId, name, contact } = walkInInput.parse(req.body);
  const branchId = req.params.id;

  const entry = await db.$transaction(async (tx) => {
    await lockBranch(tx, branchId);

    const branch = await tx.branch.findUniqueOrThrow({
      where: { id: branchId, ...staff(res.locals.uid) },
      select: { id: true },
    });

    await tx.branchService.findUniqueOrThrow({
      where: {
        id: branchServiceId,
        branchId: branch.id,
        isActive: true,
      },
    });

    const updatedBranch = await tx.branch.update({
      where: { id: branchId },
      data: { nextQueueNumber: { increment: 1 } },
      select: { nextQueueNumber: true },
    });

    return tx.queueEntry.create({
      data: {
        branchId,
        branchServiceId,
        queueNumber: updatedBranch.nextQueueNumber - 1,
        walkInName: name,
        walkInContact: contact || null,
        status: "WAITING",
      },
      select: {
        id: true,
        branchId: true,
        branchServiceId: true,
        queueNumber: true,
        walkInName: true,
        walkInContact: true,
        status: true,
        createdAt: true,
      },
    });
  });

  res.status(201).json(entry);
});

appointments.get("/queue/:id", async (req, res) => {
  const branch = await db.branch.findUniqueOrThrow({
    where: { id: req.params.id, ...staff(res.locals.uid) },
    select: {
      queueEntries: {
        where: {
          OR: [
            { status: { in: ["WAITING", "SERVING"] } },
            {
              status: "SKIPPED",
              createdAt: { gte: midnight(localDate(new Date())) },
            },
          ],
        },
        orderBy: { queueNumber: "asc" },
        select: {
          id: true,
          status: true,
          queueNumber: true,
          walkInName: true,
          walkInContact: true,
          branchService: { select: { service: { select: { name: true } } } },
        },
      },
    },
  });
  res.json(branch.queueEntries);
});
appointments.post("/queue/:id", async (req, res) => {
  const { entryId, status } = z
    .strictObject({
      entryId: z.string(),
      status: z.enum([
        "SERVING",
        "COMPLETED",
        "SKIPPED",
        "CANCELLED",
        "RECALL",
      ]),
    })
    .parse(req.body);
  const branchId = req.params.id;
  const result = await db.$transaction(async (tx) => {
    await lockBranch(tx, branchId);
    const branch = await tx.branch.findUniqueOrThrow({
      where: { id: branchId, ...staff(res.locals.uid) },
    });
    const entry = await tx.queueEntry.findUniqueOrThrow({
      where: { id: entryId, branchId },
    });
    if (
      status === "SERVING" &&
      (await tx.queueEntry.count({ where: { branchId, status: "SERVING" } }))
    )
      return false;
    const recall = status === "RECALL";
    if (
      entry.status !==
      (recall ? "SKIPPED" : status === "COMPLETED" ? "SERVING" : "WAITING")
    )
      return false;
    if (recall && localDate(entry.createdAt) !== localDate(new Date()))
      return false;
    await tx.queueEntry.update({
      where: { id: entryId },
      data: { status: recall ? "WAITING" : status },
    });
    if (entry.customerId && (recall || status === "SERVING")) {
      await notify(
        tx,
        { id: entry.customerId },
        "queueReminders",
        recall ? "Ticket recalled" : "Your turn",
        branch.name +
          " · Ticket #" +
          entry.queueNumber +
          (recall
            ? " is back in the queue."
            : " is being served. Please go to the counter."),
      );
    }
    if (entry.bookingId && status !== "SERVING")
      await tx.booking.update({
        where: {
          id: entry.bookingId,
          status: recall ? "MISSED" : "CONFIRMED",
          branchServiceId: entry.branchServiceId,
        },
        data: {
          status: recall
            ? "CONFIRMED"
            : status === "SKIPPED"
              ? "MISSED"
              : status === "COMPLETED"
                ? "COMPLETED"
                : "CANCELLED",
        },
      });
    return true;
  });
  if (!result) {
    res
      .status(409)
      .json({ error: "Check the current queue before continuing." });
    return;
  }
  res.json({ ok: true });
});
