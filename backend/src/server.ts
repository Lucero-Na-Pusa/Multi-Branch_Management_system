import express from "express";
import prisma from "./config/database.js";

const app = express();
const PORT = 3000;

app.use(express.json());

app.get("/", (_req, res) => {
  res.send("Multi-Branch Queue Management API is running!");
});

app.get("/health", async (_req, res) => {
  try {
    await prisma.$connect();
    res.json({ status: "OK", database: "Connected" });
  } catch {
    res.status(500).json({ status: "Error", database: "Disconnected" });
  }
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});