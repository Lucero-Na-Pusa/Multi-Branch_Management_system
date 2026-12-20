import express, { type ErrorRequestHandler } from "express";
import { randomBytes, createHash, timingSafeEqual, scrypt } from "node:crypto";
import { promisify } from "node:util";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import db from "./config/database.js";
import { Prisma } from "../generated/prisma/client.js";
import { appointments } from "./appointments.js";
import { management } from "./management.js";
import { profile } from "./profile.js";
import { sendEmail } from "./config/email.js";

export const live = express.Router();
const derive = promisify(scrypt);
const digest = (token: string) =>
  createHash("sha256").update(token).digest("hex");
const secret = () => randomBytes(32).toString("hex");
const createAccountToken = () => ({
  token: secret(),
  expiresAt: new Date(Date.now() + verificationExpiry),
});
const production = process.env.NODE_ENV === "production";
const appBaseUrl = new URL(
  process.env.APP_BASE_URL || (production ? "" : "http://localhost:3000"),
);
if (
  (production && appBaseUrl.protocol !== "https:") ||
  !["https:", "http:"].includes(appBaseUrl.protocol) ||
  appBaseUrl.href !== appBaseUrl.origin + "/"
) {
  throw new Error(
    "Set APP_BASE_URL to the application origin, using HTTPS in production.",
  );
}
async function lockAccount(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw`SELECT id FROM "User" WHERE id=${id} FOR UPDATE`;
}
const verificationExpiry = 24 * 60 * 60 * 1000;
const passwordResetExpiry = 30 * 60 * 1000;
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
  [
    "/login",
    "/register",
    "/verify-email",
    "/forgot-password",
    "/reset-password",
  ],
  rateLimit({
    windowMs: 60000,
    limit: 10,
    message: { error: "Too many requests. Please try again in a minute." },
  }),
);

live.post(["/login", "/register"], async (req, res) => {
  const register = req.path.toLowerCase().replace(/\/$/, "") === "/register";

  const input = register
    ? credentials
        .extend({ name: z.string().trim().min(1).max(80) })
        .parse(req.body)
    : credentials.parse(req.body);

  if (production && input.email.endsWith("@pila.example")) {
    res.status(403).json({ error: "Demo accounts are disabled." });
    return;
  }

  const user = await db.user.findUnique({ where: { email: input.email } });
  const [, salt, stored] = user?.passwordHash.split("$") ?? [];
  const fresh = salt || secret();
  const key = (await derive(input.password, fresh, 64)) as Buffer;

  const matches =
    !!stored &&
    /^[a-f0-9]{128}$/.test(stored) &&
    timingSafeEqual(key, Buffer.from(stored, "hex"));
  if (register && user && (user.emailVerified || !matches)) {
    res.status(409).json({
      error: "Account unavailable. Sign in or check your registration details.",
    });
    return;
  }
  if (!register && (!user || !matches)) {
    res.status(401).json({ error: "Email or password is incorrect." });
    return;
  }

  if (!register && !user!.emailVerified) {
    res.status(403).json({
      error: "Please verify your email before signing in.",
    });
    return;
  }

  if (register) {
    const accountToken = createAccountToken();

    await db.$transaction(async (tx) => {
      // A matching unverified account can retry after a lost or failed email.
      if (user) {
        await lockAccount(tx, user.id);
        await tx.user.findUniqueOrThrow({
          where: {
            id: user.id,
            emailVerified: false,
            passwordHash: user.passwordHash,
          },
        });
        await tx.accountToken.deleteMany({
          where: { userId: user.id, purpose: "EMAIL_VERIFICATION" },
        });
      }
      const account =
        user ??
        (await tx.user.create({
          data: {
            name: req.body.name.trim(),
            email: input.email,
            passwordHash: ["scrypt", fresh, key.toString("hex")].join("$"),
            emailVerified: false,
          },
        }));

      await tx.accountToken.create({
        data: {
          userId: account.id,
          tokenHash: digest(accountToken.token),
          purpose: "EMAIL_VERIFICATION",
          expiresAt: accountToken.expiresAt,
        },
      });
    });

    try {
      await sendEmail({
        to: input.email,
        subject: "Verify your Pila account",
        html: `
        <h2>Welcome to Pila!</h2>
        <p>Please verify your email address to activate your account.</p>
        <p>
          <a href="${appBaseUrl.origin}/auth.html?verify=${accountToken.token}">
            Verify my email
          </a>
        </p>
        <p>This link expires in 24 hours.</p>
      `,
      });
    } catch {
      res.status(503).json({
        error:
          "Verification email unavailable. Try registering again with the same email and password.",
      });
      return;
    }
    res.status(202).json({
      ok: true,
      message: "Account created. Please check your email to verify it.",
    });
    return;
  }

  const token = secret();

  await db.$transaction(async (tx) => {
    const account = user!;
    await lockAccount(tx, account.id);
    await tx.user.findUniqueOrThrow({
      where: { id: account.id, passwordHash: account.passwordHash },
    });

    await tx.session.deleteMany({
      where: { expiresAt: { lte: new Date() } },
    });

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

live.post("/verify-email", async (req, res) => {
  const input = z
    .strictObject({
      token: z
        .string()
        .length(64)
        .regex(/^[a-f0-9]+$/),
    })
    .parse(req.body);

  const accountToken = await db.accountToken.findUnique({
    where: {
      tokenHash: digest(input.token),
    },
  });

  if (
    !accountToken ||
    accountToken.purpose !== "EMAIL_VERIFICATION" ||
    accountToken.expiresAt <= new Date()
  ) {
    res.status(400).json({
      error: "This verification link is invalid or has expired.",
    });
    return;
  }

  const verified = await db.$transaction(async (tx) => {
    await lockAccount(tx, accountToken.userId);
    const used = await tx.accountToken.deleteMany({
      where: { id: accountToken.id, expiresAt: { gt: new Date() } },
    });
    if (!used.count) return false;
    await tx.user.update({
      where: { id: accountToken.userId },
      data: { emailVerified: true },
    });
    return true;
  });
  if (!verified) {
    res
      .status(400)
      .json({ error: "This verification link is invalid or has expired." });
    return;
  }

  res.json({
    ok: true,
    message: "Email verified. You can now sign in.",
  });
});

live.post("/forgot-password", async (req, res) => {
  const input = z
    .strictObject({
      email: z.email().max(254).toLowerCase(),
    })
    .parse(req.body);

  const user = await db.user.findUnique({
    where: { email: input.email },
  });

  // Always return the same response to prevent account enumeration.
  const response = {
    ok: true,
    message:
      "If an eligible account exists, a password reset email will be sent.",
  };

  if (!user || !user.emailVerified) {
    res.json(response);
    return;
  }

  const resetToken = secret();

  await db.$transaction(async (tx) => {
    await lockAccount(tx, user.id);
    await tx.accountToken.deleteMany({
      where: {
        userId: user.id,
        purpose: "PASSWORD_RESET",
      },
    });

    await tx.accountToken.create({
      data: {
        userId: user.id,
        tokenHash: digest(resetToken),
        purpose: "PASSWORD_RESET",
        expiresAt: new Date(Date.now() + passwordResetExpiry),
      },
    });
  });

  try {
    await sendEmail({
      to: user.email,
      subject: "Reset your Pila password",
      html: `
      <h2>Password reset request</h2>
      <p>We received a request to reset your Pila password.</p>
      <p>
        <a href="${appBaseUrl.origin}/auth.html?reset=${resetToken}">
          Reset my password
        </a>
      </p>
      <p>This link expires in 30 minutes.</p>
      <p>If you did not request this, you can ignore this email.</p>
    `,
    });
  } catch {
    console.error("Password reset email delivery failed.");
    await db.accountToken.deleteMany({
      where: { tokenHash: digest(resetToken) },
    });
  }
  res.json(response);
});

live.post("/reset-password", async (req, res) => {
  const input = z
    .strictObject({
      token: z
        .string()
        .length(64)
        .regex(/^[a-f0-9]+$/),
      password: z.string().min(8).max(128),
    })
    .parse(req.body);

  const accountToken = await db.accountToken.findUnique({
    where: {
      tokenHash: digest(input.token),
    },
  });

  if (
    !accountToken ||
    accountToken.purpose !== "PASSWORD_RESET" ||
    accountToken.expiresAt <= new Date()
  ) {
    res.status(400).json({
      error: "This password reset link is invalid or has expired.",
    });
    return;
  }

  const salt = secret();
  const key = (await derive(input.password, salt, 64)) as Buffer;
  const passwordHash = ["scrypt", salt, key.toString("hex")].join("$");

  const changed = await db.$transaction(async (tx) => {
    await lockAccount(tx, accountToken.userId);
    const used = await tx.accountToken.deleteMany({
      where: { id: accountToken.id, expiresAt: { gt: new Date() } },
    });
    if (!used.count) return false;
    await tx.user.update({
      where: { id: accountToken.userId },
      data: { passwordHash },
    });

    // Invalidate any remaining links and sessions with the password update.
    await tx.accountToken.deleteMany({
      where: { userId: accountToken.userId },
    });

    await tx.session.deleteMany({
      where: { userId: accountToken.userId },
    });
    return true;
  });
  if (!changed) {
    res
      .status(400)
      .json({ error: "This password reset link is invalid or has expired." });
    return;
  }

  res.json({
    ok: true,
    message: "Password reset successfully. You can now sign in.",
  });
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
live.get("/notices", async (_req, res) => {
  res.json(
    await db.notice.findMany({
      where: { userId: res.locals.uid },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true,
        title: true,
        message: true,
        createdAt: true,
        readAt: true,
      },
    }),
  );
});
live.post("/notices/read", async (req, res) => {
  const { ids } = z
    .strictObject({ ids: z.array(z.string()).max(50) })
    .parse(req.body);
  await db.notice.updateMany({
    where: { userId: res.locals.uid, id: { in: ids }, readAt: null },
    data: { readAt: new Date() },
  });
  res.json({ ok: true });
});
live.use(profile, appointments, management);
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
