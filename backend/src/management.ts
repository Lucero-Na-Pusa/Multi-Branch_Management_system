import { Router } from "express";
import { z } from "zod";
import db from "./config/database.js";
import { lockBranch } from "./appointments.js";

export const management = Router();
const text = z.string().trim().min(1).max(120);
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const change = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("organization"), name: text }),
  z.strictObject({
    kind: z.literal("branch"),
    id: text.optional(),
    name: text,
    address: text,
  }),
  z.strictObject({
    kind: z.literal("offer"),
    branchId: text,
    id: text.optional(),
    name: text,
    price: z.number().min(0).max(99999999).multipleOf(0.01),
    durationMinutes: z.int().min(1).max(720),
  }),
  z.strictObject({
    kind: z.literal("hours"),
    branchId: text,
    id: text.optional(),
    weekday: z.enum([
      "MONDAY",
      "TUESDAY",
      "WEDNESDAY",
      "THURSDAY",
      "FRIDAY",
      "SATURDAY",
      "SUNDAY",
    ]),
    opensAt: clock,
    closesAt: clock,
  }),
  z.strictObject({
    kind: z.literal("staff"),
    branchId: text,
    email: z.email().toLowerCase(),
  }),
  z.strictObject({
    kind: z.literal("remove"),
    branchId: text,
    target: z.enum(["branch", "offer", "hours", "staff"]),
    id: text,
  }),
]);
const access = (id: string, userId: string) => ({
  id,
  memberships: { some: { userId, role: "ADMIN" as const } },
});
management.get("/admin/:org", async (req, res) => {
  res.json(
    await db.organization
      .findUniqueOrThrow({
        where: access(req.params.org, res.locals.uid),
        select: {
          name: true,
          branches: {
            orderBy: { name: "asc" },
            select: {
              id: true,
              name: true,
              address: true,
              operatingHours: true,
              branchServices: {
                select: {
                  id: true,
                  price: true,
                  durationMinutes: true,
                  isActive: true,
                  service: { select: { name: true, organizationId: true } },
                },
              },
              staffAssignments: {
                select: { id: true, user: { select: { email: true } } },
              },
            },
          },
        },
      })
      .then((org) => ({
        ...org,
        branches: org.branches.map((b) => ({
          ...b,
          branchServices: b.branchServices.filter(
            (s) => s.service.organizationId === req.params.org,
          ),
        })),
      })),
  );
});
management.post("/admin/:org", async (req, res) => {
  const data = change.parse(req.body);
  const organizationId = req.params.org;
  const conflict = await db.$transaction(async (tx) => {
    await tx.organization.findUniqueOrThrow({
      where: access(organizationId, res.locals.uid),
    });
    if (data.kind === "organization") {
      await tx.organization.update({
        where: { id: organizationId },
        data: { name: data.name },
      });
      return;
    }
    if (data.kind === "branch" && !data.id) {
      await tx.branch.create({
        data: { name: data.name, address: data.address, organizationId },
      });
      return;
    }
    const branchId = data.kind === "branch" ? data.id! : data.branchId;
    await lockBranch(tx, branchId);
    await tx.branch.findUniqueOrThrow({
      where: { id: branchId, organizationId },
    });
    if (data.kind === "branch") {
      await tx.branch.update({
        where: { id: branchId },
        data: { name: data.name, address: data.address },
      });
      return;
    }
    if (data.kind === "staff") {
      const user = await tx.user.findUniqueOrThrow({
        where: { email: data.email },
      });
      const member = await tx.organizationMembership.upsert({
        where: { organizationId_userId: { organizationId, userId: user.id } },
        create: { organizationId, userId: user.id, role: "STAFF" },
        update: {},
      });
      if (member.role !== "STAFF")
        return "Administrators cannot be assigned as staff.";
      await tx.branchStaffAssignment.create({
        data: { branchId, userId: user.id },
      });
      return;
    }
    if (data.kind === "remove") {
      const where = { id: data.id, branchId };
      switch (data.target) {
        case "branch":
          if (data.id !== branchId) return "Check the branch.";
          await tx.branch.delete({ where: { id: branchId } });
          break;
        case "staff":
          await tx.branchStaffAssignment.delete({ where });
          break;
        case "hours":
          await tx.branchOperatingHour.delete({ where });
          break;
        case "offer":
          await tx.branchService.delete({ where });
          break;
      }
      return;
    }
    if (data.kind === "hours") {
      const { weekday, opensAt, closesAt, id } = data;
      if (
        opensAt >= closesAt ||
        (await tx.branchOperatingHour.count({
          where: {
            branchId,
            weekday,
            opensAt: { lt: closesAt },
            closesAt: { gt: opensAt },
            ...(id ? { id: { not: id } } : {}),
          },
        }))
      )
        return "Choose a non-overlapping opening period.";
      const period = { branchId, weekday, opensAt, closesAt };
      if (id)
        await tx.branchOperatingHour.update({
          where: { id, branchId },
          data: period,
        });
      else await tx.branchOperatingHour.create({ data: period });
      return;
    }
    const { id, price, durationMinutes, name } = data;
    if (id) {
      const existing = await tx.branchService.findUniqueOrThrow({
        where: { id, branchId },
        include: { service: true },
      });
      if (
        existing.service.name !== name ||
        existing.service.organizationId !== organizationId
      )
        return "Service names are fixed.";
      if (
        existing.durationMinutes !== durationMinutes &&
        (await tx.booking.count({
          where: {
            branchServiceId: id,
            status: { in: ["PENDING", "CONFIRMED"] },
          },
        }))
      )
        return "Resolve active bookings before changing duration.";
      await tx.branchService.update({
        where: { id },
        data: { price, durationMinutes },
      });
    } else {
      const service = await tx.service.upsert({
        where: { organizationId_name: { organizationId, name } },
        create: { organizationId, name },
        update: {},
      });
      await tx.branchService.create({
        data: { branchId, serviceId: service.id, price, durationMinutes },
      });
    }
  });
  if (conflict) {
    res.status(409).json({ error: conflict });
    return;
  }
  res.json({ ok: true });
});
