import express from "express";
import { resolve } from "node:path";
import prisma from "./config/database.js";
import { listBranches } from "./directory.js";

const app = express();
const PORT = Number(process.env.PORT ?? 3000);
const HOST = process.env.HOST ?? "127.0.0.1";
const frontend = resolve("../frontend");

app.use(express.json());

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
    res.json({ branches: await listBranches() });
  } catch {
    res.status(503).json({ error: "Directory unavailable" });
  }
});

app.get("/directory", (_req, res) => {
  res.sendFile(resolve(frontend, "directory.html"));
});
app.use("/dist", express.static(resolve(frontend, "dist")));

const server = app.listen(PORT, HOST, () => {
  const address = server.address();
  if (address && typeof address !== "string") {
    console.log(`Server running at http://${HOST}:${address.port}`);
  }
});
