import { notify, midnight, manilaDate } from "./operations.js";
import { Router } from "express";
import { z } from "zod";
import db from "./config/database.js";
import { lockBranch, openingTime, weekdayOf } from "./appointments.js";
import type {
  Prisma,
  BranchOperatingHour,
} from "../generated/prisma/client.js";

export const management = Router();
const text = z.string().trim().min(1).max(120);
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const change = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("deadlines"),
    branchId: text,
    cancelMinutes: z.int().min(0).max(10080),
    graceMinutes: z.int().min(0).max(1440),
  }),
  z.strictObject({
    kind: z.literal("closure"),
    branchId: text,
    date: z.iso.date(),
    closed: z.boolean(),
  }),
  z.strictObject({
    kind: z.literal("announcement"),
    branchId: text,
    message: z.string().trim().min(1).max(500),
  }),
  z.strictObject({ kind: z.literal("organization"), name: text }),
  z.strictObject({ kind: z.literal("createOrganization"), name: text }),
  z.strictObject({ kind: z.literal("deleteOrganization"), confirmation: text }),
  z.strictObject({
    kind: z.literal("member"),
    existing: z.boolean(),
    email: z.email().toLowerCase(),
    role: z.enum(["ADMIN", "STAFF", "REMOVE"]),
  }),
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
type Period = Pick<BranchOperatingHour, "weekday" | "opensAt" | "closesAt">;

// Called under the same branch lock as booking creation. Only visits covered
// by the old period can lose coverage when this one period changes.
async function displacesVisit(
  tx: Prisma.TransactionClient,
  branchId: string,
  id: string,
  replacement?: Period,
) {
  const old = await tx.branchOperatingHour.findUniqueOrThrow({
    where: { id, branchId },
  });
  const visits = await tx.booking.findMany({
    where: {
      branchService: { branchId },
      status: { in: ["PENDING", "CONFIRMED"] },
      scheduledAt: { gte: midnight(manilaDate(new Date())) },
    },
    select: {
      scheduledAt: true,
      branchService: { select: { durationMinutes: true } },
    },
  });
  return visits.some(({ scheduledAt, branchService }) => {
    const date = manilaDate(scheduledAt);
    const day = weekdayOf(date);
    const end = +scheduledAt + branchService.durationMinutes * 60000;
    const covers = (period: Period) =>
      period.weekday === day &&
      +scheduledAt >= openingTime(date, period.opensAt) &&
      end <= openingTime(date, period.closesAt);
    return covers(old) && (!replacement || !covers(replacement));
  });
}
const hoursConflict = "Resolve active bookings before changing these hours.";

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
          memberships: {
            orderBy: { createdAt: "asc" },
            select: {
              role: true,
              user: { select: { name: true, email: true } },
            },
          },
          branches: {
            orderBy: { name: "asc" },
            select: {
              id: true,
              name: true,
              address: true,
              operatingHours: true,
              closedDates: true,
              cancelMinutes: true,
              graceMinutes: true,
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

management.get("/admin/:org/analytics", async (req, res) => {
  const organizationId = req.params.org;
  const userId = res.locals.uid;

  // Verify that the requester is an administrator.
  await db.organization.findUniqueOrThrow({
    where: access(organizationId, userId),
    select: { id: true },
  });

  const bookingStatuses = [
    "MISSED",
    "PENDING",
    "CONFIRMED",
    "CANCELLED",
    "COMPLETED",
  ] as const;

  const queueStatuses = [
    "WAITING",
    "SERVING",
    "COMPLETED",
    "SKIPPED",
    "CANCELLED",
  ] as const;

  // Retrieve status totals and branch data.
  const [bookingCounts, queueCounts, branches] = await Promise.all([
    Promise.all(
      bookingStatuses.map(async (status) => ({
        status,
        count: await db.booking.count({
          where: {
            status,
            branchService: {
              branch: { organizationId },
            },
          },
        }),
      })),
    ),

    Promise.all(
      queueStatuses.map(async (status) => ({
        status,
        count: await db.queueEntry.count({
          where: {
            status,
            branch: { organizationId },
          },
        }),
      })),
    ),

    db.branch.findMany({
      where: { organizationId },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        branchServices: {
          where: {
            service: { organizationId },
          },
          select: {
            service: {
              select: { id: true, name: true },
            },
            _count: {
              select: {
                bookings: true,
                queueEntries: true,
              },
            },
          },
        },
      },
    }),
  ]);

  // Calculate totals for each branch and service.
  const serviceTotals = new Map<
    string,
    { serviceId: string; name: string; bookings: number }
  >();

  const branchTotals = branches.map((branch) => {
    let bookings = 0;
    let queueEntries = 0;

    for (const offer of branch.branchServices) {
      bookings += offer._count.bookings;
      queueEntries += offer._count.queueEntries;

      const serviceId = offer.service.id;
      const existing = serviceTotals.get(serviceId);

      serviceTotals.set(serviceId, {
        serviceId,
        name: offer.service.name,
        bookings: (existing?.bookings ?? 0) + offer._count.bookings,
      });
    }

    return {
      id: branch.id,
      name: branch.name,
      bookings,
      queueEntries,
    };
  });

  const total = (items: { count: number }[]) =>
    items.reduce((sum, item) => sum + item.count, 0);

  res.json({
    bookings: {
      total: total(bookingCounts),
      byStatus: bookingCounts,
    },
    queue: {
      total: total(queueCounts),
      byStatus: queueCounts,
    },
    branches: branchTotals,
    services: [...serviceTotals.values()].sort(
      (a, b) => b.bookings - a.bookings,
    ),
  });
});

management.post("/admin/:org", async (req, res) => {
  const data = change.parse(req.body);
  const organizationId = req.params.org;
  const conflict = await db.$transaction(async (tx) => {
    // Serialize membership and lifecycle writes, then recheck the caller's role.
    await tx.$queryRaw`SELECT id FROM "Organization" WHERE id=${organizationId} FOR UPDATE`;
    const org = await tx.organization.findUniqueOrThrow({
      where: access(organizationId, res.locals.uid),
    });
    if (data.kind === "createOrganization") {
      const created = await tx.organization.create({
        data: {
          name: data.name,
          memberships: { create: { userId: res.locals.uid, role: "ADMIN" } },
        },
        select: { id: true },
      });
      return { organizationId: created.id };
    }
    if (data.kind === "deleteOrganization") {
      if (data.confirmation !== org.name)
        return "Enter the current organization name to delete it.";
      if (await tx.branch.count({ where: { organizationId } }))
        return "Remove all branches first. Booking and queue history must be retained.";
      if (
        await tx.organizationMembership.count({
          where: { organizationId, userId: { not: res.locals.uid } },
        })
      )
        return "Remove other members before deleting the organization.";
      await tx.organization.delete({ where: { id: organizationId } });
      return { organizationId: null };
    }
    if (data.kind === "member") {
      const user = await tx.user.findUniqueOrThrow({
        where: { email: data.email, emailVerified: true },
        select: { id: true },
      });
      if (user.id === res.locals.uid)
        return "Another administrator must change your access.";
      const where = {
        organizationId_userId: { organizationId, userId: user.id },
      };
      if (!data.existing) {
        if (data.role === "REMOVE") return "Choose a role.";
        await tx.organizationMembership.create({
          data: { organizationId, userId: user.id, role: data.role },
        });
        return;
      }
      if (data.role !== "STAFF") {
        await tx.branchStaffAssignment.deleteMany({
          where: { userId: user.id, branch: { organizationId } },
        });
      }
      if (data.role === "REMOVE") {
        await tx.organizationMembership.delete({ where });
      } else {
        await tx.organizationMembership.update({
          where,
          data: { role: data.role },
        });
      }
      return;
    }
    if (data.kind === "organization") {
      await tx.organization.update({
        where: { id: organizationId },
        data: { name: data.name },
      });
      return { organizationId };
    }
    if (data.kind === "branch" && !data.id) {
      await tx.branch.create({
        data: { name: data.name, address: data.address, organizationId },
      });
      return;
    }
    const branchId = data.kind === "branch" ? data.id! : data.branchId;
    await lockBranch(tx, branchId);
    const branch = await tx.branch.findUniqueOrThrow({
      where: { id: branchId, organizationId },
    });
    if (data.kind === "deadlines") {
      const { cancelMinutes, graceMinutes } = data;
      await tx.branch.update({
        where: { id: branchId },
        data: { cancelMinutes, graceMinutes },
      });
      return { message: "Deadlines saved." };
    }
    if (data.kind === "closure") {
      const dates = new Set(branch.closedDates);
      if (data.closed) {
        if (data.date < manilaDate(new Date()))
          return "Choose today or a future date.";
        const start = midnight(data.date);
        if (
          await tx.booking.count({
            where: {
              branchService: { branchId },
              scheduledAt: { gte: start, lt: new Date(+start + 86400000) },
              status: { in: ["CONFIRMED", "PENDING"] },
            },
          })
        )
          return "Resolve active bookings before closing this date.";
        dates.add(data.date);
      } else dates.delete(data.date);
      await tx.branch.update({
        where: { id: branchId },
        data: { closedDates: [...dates].sort() },
      });
      return { message: data.closed ? "Date closed." : "Date reopened." };
    }
    if (data.kind === "announcement") {
      await notify(
        tx,
        {
          bookings: {
            some: { branchService: { branchId }, status: "CONFIRMED" },
          },
        },
        "branchAlerts",
        "Branch announcement",
        branch.name + " · " + data.message,
      );
      return { message: "Announcement queued for subscribers." };
    }
    if (data.kind === "branch") {
      await tx.branch.update({
        where: { id: branchId },
        data: { name: data.name, address: data.address },
      });
      return;
    }
    if (data.kind === "staff") {
      const user = await tx.user.findUniqueOrThrow({
        where: { email: data.email, emailVerified: true },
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
          if (await displacesVisit(tx, branchId, data.id)) return hoursConflict;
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
      if (id && (await displacesVisit(tx, branchId, id, period)))
        return hoursConflict;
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
  if (typeof conflict === "string") {
    res.status(409).json({ error: conflict });
    return;
  }
  res.json({ ok: true, ...conflict });
});
