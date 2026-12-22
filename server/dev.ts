/** Local server: one port for the API, /mcp and the React app. */
import express from "express";
import { resolve } from "node:path";
import { createApp } from "./app.js";
import { config } from "./config.js";

const app = createApp();

if (process.argv.includes("--prod")) {
  app.use(express.static("dist"));
  app.get("/{*path}", (_req, res) => res.sendFile(resolve("dist/index.html")));
} else {
  const { createServer } = await import("vite");
  const vite = await createServer({ server: { middlewareMode: true, hmr: { port: config.port + 20000 } }, appType: "spa" });
  app.use(vite.middlewares);
}

app.listen(config.port, () => console.log(`Twiggy Genie on http://localhost:${config.port}  (MCP at /mcp)`));
