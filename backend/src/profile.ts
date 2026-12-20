import { Router } from "express";
import { randomBytes, timingSafeEqual, scrypt } from "node:crypto";
import { promisify } from "node:util";
import { z } from "zod";
import db from "./config/database.js";

export const profile = Router();

const derive = promisify(scrypt);

const detailsInput = z.strictObject({
  name: z.string().trim().min(1).max(80),
  phone: z
    .string()
    .trim()
    .max(20)
    .refine(
      (value) =>
        value === "" ||
        (/^\+?[()\d\s-]{7,20}$/.test(value) &&
          value.replace(/\D/g, "").length >= 7),
      "Enter a valid phone number.",
    ),
});

const preferencesInput = z
  .strictObject({
    bookingConfirmations: z.boolean().optional(),
    queueReminders: z.boolean().optional(),
    branchAlerts: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0);

const passwordInput = z
  .strictObject({
    currentPassword: z.string().min(1).max(128),
    newPassword: z.string().min(8).max(128),
  })
  .refine(
    (value) => value.currentPassword !== value.newPassword,
    "Choose a new password that differs from your current one.",
  );

const identity = {
  id: true,
  name: true,
  email: true,
  phone: true,
  bookingConfirmations: true,
  queueReminders: true,
  branchAlerts: true,
  createdAt: true,
} as const;

profile.get("/profile", async (_req, res) => {
  const user = await db.user.findUniqueOrThrow({
    where: { id: res.locals.uid },
    select: identity,
  });

  res.json({
    name: user.name,
    email: user.email,
    phone: user.phone ?? "",
    memberSince: new Intl.DateTimeFormat("en-US", {
      month: "long",
      year: "numeric",
    }).format(user.createdAt),
    preferences: {
      bookingConfirmations: user.bookingConfirmations,
      queueReminders: user.queueReminders,
      branchAlerts: user.branchAlerts,
    },
  });
});

profile.patch("/profile", async (req, res) => {
  const input = detailsInput.parse(req.body);

  const user = await db.user.update({
    where: { id: res.locals.uid },
    data: {
      name: input.name,
      phone: input.phone || null,
    },
    select: identity,
  });

  res.json({
    name: user.name,
    email: user.email,
    phone: user.phone ?? "",
    memberSince: new Intl.DateTimeFormat("en-US", {
      month: "long",
      year: "numeric",
    }).format(user.createdAt),
    preferences: {
      bookingConfirmations: user.bookingConfirmations,
      queueReminders: user.queueReminders,
      branchAlerts: user.branchAlerts,
    },
  });
});

profile.patch("/profile/preferences", async (req, res) => {
  const input = preferencesInput.parse(req.body);

  const user = await db.user.update({
    where: { id: res.locals.uid },
    data: input,
    select: {
      bookingConfirmations: true,
      queueReminders: true,
      branchAlerts: true,
    },
  });

  res.json({
    bookingConfirmations: user.bookingConfirmations,
    queueReminders: user.queueReminders,
    branchAlerts: user.branchAlerts,
  });
});

profile.patch("/profile/password", async (req, res) => {
  const input = passwordInput.parse(req.body);

  const user = await db.user.findUniqueOrThrow({
    where: { id: res.locals.uid },
    select: { passwordHash: true },
  });

  const [, salt, stored] = user.passwordHash.split("$");

  if (!salt || !stored || !/^[a-f0-9]{128}$/.test(stored)) {
    res.status(500).json({ error: "Password credentials are unavailable." });
    return;
  }

  const currentKey = (await derive(input.currentPassword, salt, 64)) as Buffer;
  const storedKey = Buffer.from(stored, "hex");

  if (!timingSafeEqual(currentKey, storedKey)) {
    res.status(401).json({ error: "Current password is incorrect." });
    return;
  }

  const newSalt = randomBytes(32).toString("hex");

  const newKey = (await derive(input.newPassword, newSalt, 64)) as Buffer;

  await db.$transaction([
    db.user.update({
      where: { id: res.locals.uid, passwordHash: user.passwordHash },
      data: {
        passwordHash: ["scrypt", newSalt, newKey.toString("hex")].join("$"),
      },
    }),
    db.accountToken.deleteMany({
      where: { userId: res.locals.uid, purpose: "PASSWORD_RESET" },
    }),
    db.session.deleteMany({
      where: { userId: res.locals.uid },
    }),
  ]);

  res.clearCookie("pila", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/api/live",
  });

  res.json({ ok: true, message: "Password updated. Please sign in again." });
});
