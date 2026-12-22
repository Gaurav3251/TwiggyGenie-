// Separate from vite.config.ts, whose root is the web folder.
import { defineConfig } from "vitest/config";

export default defineConfig({ test: { include: ["tests/**/*.test.ts"], testTimeout: 20_000 } });
