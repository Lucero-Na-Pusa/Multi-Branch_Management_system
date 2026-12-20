import { startOperations } from "./operations.js";
import express from "express";
import { isIP } from "node:net";
import { resolve } from "node:path";
import prisma from "./config/database.js";
import { listBranches } from "./directory.js";
import { isDirectory } from "./directoryContract.js";
import { live } from "./live.js";

const app = express();
const proxy = process.env.PILA_PROXY_IP;
if (proxy !== undefined) {
  if (!isIP(proxy)) throw Error("PILA_PROXY_IP must be one proxy IP address.");
  app.set("trust proxy", proxy);
}
const PORT = Number(process.env.PORT ?? 3000);
const HOST = process.env.HOST ?? "127.0.0.1";
const frontend = resolve("../frontend");

app.disable("x-powered-by");
app.use("/api", (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
app.use("/api/live", live);
app.get("/app", (_req, res) => res.sendFile(resolve(frontend, "live.html")));
app.get("/auth.html", (_req, res) => {
  res.set({ "Referrer-Policy": "no-referrer", "Cache-Control": "no-store" });
  res.sendFile(resolve(frontend, "live.html"));
});
app.all("/api/directory", (req, res, next) => {
  if (!["GET", "HEAD"].includes(req.method)) {
    res
      .set("Allow", "GET, HEAD")
      .status(405)
      .json({ error: "Method not allowed" });
    return;
  }
  if (
    /\?./.test(req.originalUrl) ||
    req.headers["transfer-encoding"] ||
    Number(req.headers["content-length"] ?? 0) !== 0
  ) {
    res.status(400).json({ error: "Unexpected parameters or body" });
    return;
  }
  next();
});

app.get("/", (_req, res) => {
  res.send("Multi-Branch Queue Management API is running!");
});

app.get("/health", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: "OK", database: "Connected" });
  } catch {
    res.status(500).json({ status: "Error", database: "Disconnected" });
  }
});

app.get("/api/directory", async (_req, res) => {
  try {
    const branches = await listBranches();
    if (!isDirectory(branches)) throw new Error("Invalid directory data");
    res.json({ branches });
  } catch {
    res.status(503).json({ error: "Directory unavailable" });
  }
});

app.use("/api", (_req, res) => {
  res.status(404).json({ error: "Not found" });
});

app.get("/directory", (_req, res) => {
  res.sendFile(resolve(frontend, "directory.html"));
});
app.use("/dist", express.static(resolve(frontend, "dist")));

const server = app.listen(PORT, HOST, () => {
  startOperations();
  const address = server.address();
  if (address && typeof address !== "string") {
    console.log(`Server running at http://${HOST}:${address.port}`);
  }
});
