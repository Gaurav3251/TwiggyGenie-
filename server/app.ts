import express, { type ErrorRequestHandler } from "express";
import { z } from "zod";
import { AppError } from "./errors.js";
import { api } from "./http/routes.js";
import { mcpEndpoint } from "./mcp/server.js";

export const errorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) return next(err);
  if (err instanceof AppError) return void res.status(err.status).json({ error: { code: err.code, message: err.message } });
  if (err instanceof z.ZodError)
    return void res.status(400).json({ error: { code: "invalid_input", message: z.prettifyError(err) } });
  if (err?.type === "entity.parse.failed") return void res.status(400).json({ error: { code: "invalid_json", message: "Invalid JSON" } });
  console.error(err);
  res.status(500).json({ error: { code: "internal", message: "Something went wrong" } });
};

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "100kb" }));
  app.use("/api", api);
  app.all("/mcp", mcpEndpoint);
  app.use("/api", (_req, res) => void res.status(404).json({ error: { code: "not_found", message: "Unknown endpoint" } }));
  app.use(errorHandler);
  return app;
}
