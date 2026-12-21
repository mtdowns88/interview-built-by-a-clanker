import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["test/**/*.test.ts"],
    // Points DATA_FILE at a fresh temp file for each test file.
    setupFiles: ["test/setup.ts"],
    restoreMocks: true,
  },
});
