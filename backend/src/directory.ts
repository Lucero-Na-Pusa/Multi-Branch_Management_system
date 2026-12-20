import prisma from "./config/database.js";

// Only public directory fields. Staff assignments, contacts, bookings and
// queue counters must never reach the unauthenticated browser.
export async function listBranches() {
  const branches = await prisma.branch.findMany({
    orderBy: [{ organization: { name: "asc" } }, { name: "asc" }, { id: "asc" }],
    select: {
      id: true,
      name: true,
      address: true,
      organization: { select: { id: true, name: true } },
      operatingHours: {
        orderBy: [{ weekday: "asc" }, { opensAt: "asc" }],
        select: { weekday: true, opensAt: true, closesAt: true },
      },
      branchServices: {
        where: { isActive: true },
        orderBy: { service: { name: "asc" } },
        select: {
          id: true,
          durationMinutes: true,
          service: { select: { name: true, organizationId: true } },
        },
      },
    },
  });
  return branches.map(({ branchServices, ...branch }) => ({
    ...branch,
    services: branchServices
      .filter(({ service }) => service.organizationId === branch.organization.id)
      .map(({ id, service, durationMinutes }) => ({
        branchServiceId: id,
        name: service.name,
        durationMinutes,
      })),
  }));
}
