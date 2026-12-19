import express, { type ErrorRequestHandler } from "express";
import { randomBytes, createHash, timingSafeEqual, scrypt } from "node:crypto";
import { promisify } from "node:util";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import db from "./config/database.js";
import { Prisma } from "../generated/prisma/client.js";
import { appointments } from "./appointments.js";
import { management } from "./management.js";

export const live = express.Router();
const derive = promisify(scrypt);
const digest = (token: string) =>
  createHash("sha256").update(token).digest("hex");
const secret = () => randomBytes(32).toString("hex");
const production = process.env.NODE_ENV === "production";
const cookie = {
  httpOnly: true,
  secure: production,
  sameSite: "strict" as const,
  path: "/api/live",
};
const credentials = z.strictObject({
  email: z.email().max(254).toLowerCase(),
  password: z.string().min(8).max(128),
});
const identity = { id: true, name: true, email: true } as const;
live.use(
  (req, res, next) => {
    if (
      req.method !== "GET" &&
      req.method !== "HEAD" &&
      (!req.is("application/json") || req.get("X-Pila") !== "1")
    ) {
      res.status(403).json({ error: "Use the Pila app." });
      return;
    }
    next();
  },
  express.json({ limit: "12kb" }),
);

live.use(
  ["/login", "/register"],
  rateLimit({
    windowMs: 60000,
    limit: 20,
    message: { error: "Try again in a minute." },
  }),
);
live.post(["/login", "/register"], async (req, res) => {
  const register = req.path.toLowerCase().replace(/\/$/, "") === "/register";
  const input = (
    register
      ? credentials.extend({ name: z.string().trim().min(1).max(80) })
      : credentials
  ).parse(req.body);
  if (production && input.email.endsWith("@pila.example")) {
    res.status(403).json({ error: "Demo accounts are disabled." });
    return;
  }
  const user = await db.user.findUnique({ where: { email: input.email } });
  const [, salt, stored] = user?.passwordHash.split("$") ?? [];
  const fresh = register || !salt ? secret() : salt;
  const key = (await derive(input.password, fresh, 64)) as Buffer;
  if (
    !register &&
    (!user ||
      !stored ||
      !/^[a-f0-9]{128}$/.test(stored) ||
      !timingSafeEqual(key, Buffer.from(stored, "hex")))
  ) {
    res.status(401).json({ error: "Email or password is incorrect." });
    return;
  }
  const token = secret();
  await db.$transaction(async (tx) => {
    const account = register
      ? await tx.user.create({
          data: {
            name: req.body.name.trim(),
            email: input.email,
            passwordHash: ["scrypt", fresh, key.toString("hex")].join("$"),
          },
        })
      : user!;
    await tx.session.deleteMany({ where: { expiresAt: { lte: new Date() } } });
    await tx.session.create({
      data: {
        digest: digest(token),
        userId: account.id,
        expiresAt: new Date(Date.now() + 28800000),
      },
    });
  });
  res.cookie("pila", token, { ...cookie, maxAge: 28800000 }).json({ ok: true });
});
live.use(async (req, res, next) => {
  const token = req.headers.cookie?.match(
    /(?:^|;\s*)pila=([a-f0-9]{64})(?:;|$)/,
  )?.[1];
  const session =
    token &&
    (await db.session.findUnique({ where: { digest: digest(token) } }));
  if (!session || session.expiresAt <= new Date()) {
    res.status(401).json({ error: "Please sign in." });
    return;
  }
  res.locals.uid = session.userId;
  res.locals.digest = session.digest;
  next();
});
live.post("/logout", async (_req, res) => {
  await db.session.deleteMany({ where: { digest: res.locals.digest } });
  res.clearCookie("pila", cookie).json({ ok: true });
});
live.get("/me", async (_req, res) => {
  res.json(
    await db.user.findUniqueOrThrow({
      where: { id: res.locals.uid },
      select: {
        ...identity,
        memberships: {
          select: {
            role: true,
            organization: { select: { id: true, name: true } },
          },
        },
        staffAssignments: {
          select: {
            branch: { select: { id: true, name: true, organizationId: true } },
          },
        },
      },
    }),
  );
});
live.use(appointments, management);
const errors: ErrorRequestHandler = (err, _req, res, _next) => {
  if (
    err instanceof z.ZodError ||
    err.type === "entity.parse.failed" ||
    err.type === "entity.too.large"
  ) {
    res.status(400).json({ error: "Check the submitted fields." });
    return;
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2025") {
      res.status(404).json({ error: "Record unavailable." });
      return;
    }
    if (["P2002", "P2003", "P2034"].includes(err.code)) {
      res
        .status(409)
        .json({ error: "Conflicting record. Refresh and try again." });
      return;
    }
  }
  res.status(503).json({ error: "Service unavailable. Try again." });
};
live.use(errors);
