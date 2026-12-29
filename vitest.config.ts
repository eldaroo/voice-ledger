import { defineConfig } from "vitest/config";

// The first test waits for Postgres to start, which can take seconds on a busy machine.
export default defineConfig({ test: { testTimeout: 60_000, hookTimeout: 60_000 } });
