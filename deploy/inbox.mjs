import { createServer } from "node:http";
import { randomUUID } from "node:crypto";

// Keep messages in memory. Only processes inside this container can read them.
const messages = [];
createServer(async (req, res) => {
  if (req.url === "/health") return res.end("ok");
  if (req.url === "/messages" && req.socket.remoteAddress === "127.0.0.1")
    return res.end(JSON.stringify(messages));
  if (req.method !== "POST" || req.url !== "/emails")
    return res.writeHead(404).end();
  try {
    let body = "";
    req.setEncoding("utf8");
    for await (const part of req) {
      body += part;
      if (body.length > 65536) return res.writeHead(413).end();
    }
    const { to, subject, html } = JSON.parse(body);
    messages.push({ to, subject, html });
    if (messages.length > 100) messages.shift();
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ id: randomUUID() }));
  } catch {
    res.writeHead(400).end();
  }
}).listen(8080, "0.0.0.0");
