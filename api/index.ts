// Vercel serverless entry point. vercel.json sends /api/* and /mcp here.
import { createApp } from "../server/app.js";

export default createApp();
