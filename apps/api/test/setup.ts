import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll } from "vitest";

// Each test file runs with its own module registry, so db.ts loads fresh and
// reads this file. A new temp dir per test file keeps them fully isolated and
// keeps tests away from the real apps/api/data/db.json.
const dir = mkdtempSync(join(tmpdir(), "personas-api-test-"));
process.env.DATA_FILE = join(dir, "db.json");

afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
});
