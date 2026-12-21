import type { FastifyInstance } from "fastify";
import type { Persona } from "@acme/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { makeApp } from "./helpers.js";

let app: FastifyInstance;
beforeAll(async () => {
  app = await makeApp();
});
afterAll(() => app.close());

const list = async (query = "") => {
  const res = await app.inject({ method: "GET", url: `/personas${query}` });
  expect(res.statusCode).toBe(200);
  return res.json<Persona[]>();
};

describe("GET /personas", () => {
  it("lists the whole catalog without signing in", async () => {
    const personas = await list();
    expect(personas).toHaveLength(15);
    expect(new Set(personas.map((p) => p.id)).size).toBe(15);
  });

  it("returns prices in dollars", async () => {
    const rex = (await list()).find((p) => p.id === "p-001")!;
    expect(rex.price).toBe(49.99);
  });

  describe("search (q)", () => {
    it("matches the name, case-insensitively", async () => {
      expect((await list("?q=ZARA")).map((p) => p.id)).toEqual(["p-002"]);
    });

    it("matches across fields: name, and capabilities of other personas", async () => {
      // "Refactor Rex" by name; p-014 lists "Incremental refactoring".
      expect((await list("?q=REFACTOR")).map((p) => p.id)).toEqual(["p-001", "p-014"]);
    });

    it("matches capabilities", async () => {
      const ids = (await list("?q=terraform")).map((p) => p.id);
      expect(ids).toContain("p-008");
    });

    it("matches the description", async () => {
      const ids = (await list("?q=N%2B1")).map((p) => p.id); // "N+1"
      expect(ids).toEqual(["p-005"]);
    });

    it("returns nothing for an unmatched term", async () => {
      expect(await list("?q=zzzzzz")).toEqual([]);
    });
  });

  it("filters by specialty", async () => {
    const personas = await list("?specialty=Security");
    expect(personas.map((p) => p.id).sort()).toEqual(["p-002", "p-011"]);
  });

  it("filters by tier", async () => {
    const personas = await list("?tier=Starter");
    expect(personas.length).toBeGreaterThan(0);
    expect(personas.every((p) => p.tier === "Starter")).toBe(true);
  });

  it("filters by minimum price, inclusive", async () => {
    const personas = await list("?minPrice=59.99");
    expect(personas.length).toBeGreaterThan(0);
    expect(personas.every((p) => p.price >= 59.99)).toBe(true);
    expect(personas.some((p) => p.price === 59.99)).toBe(true);
  });

  it("filters by maximum price, inclusive", async () => {
    const personas = await list("?maxPrice=39.99");
    expect(personas.map((p) => p.price).sort()).toEqual([34.99, 39.99]);
  });

  it("combines a price range with other filters", async () => {
    const personas = await list("?minPrice=50&maxPrice=60&specialty=Engineering");
    expect(personas.map((p) => p.id).sort()).toEqual(["p-007", "p-013"]);
  });

  it.each([
    ["price-asc", (a: Persona, b: Persona) => a.price - b.price],
    ["price-desc", (a: Persona, b: Persona) => b.price - a.price],
    ["rating-desc", (a: Persona, b: Persona) => b.rating - a.rating],
    ["name-asc", (a: Persona, b: Persona) => a.name.localeCompare(b.name)],
  ])("sorts by %s", async (sort, compare) => {
    const personas = await list(`?sort=${sort}`);
    const expected = [...personas].sort(compare);
    expect(personas.map((p) => p.id)).toEqual(expected.map((p) => p.id));
  });

  it("treats a blank price as not set", async () => {
    expect(await list("?minPrice=&maxPrice=")).toHaveLength(15);
  });

  it.each([
    ["a non-numeric price", "?minPrice=abc", "minPrice"],
    ["a negative price", "?maxPrice=-5", "maxPrice"],
    ["an infinite price", "?maxPrice=Infinity", "maxPrice"],
    ["an unknown specialty", "?specialty=Cooking", "specialty"],
    ["an unknown tier", "?tier=Platinum", "tier"],
    ["an unknown sort", "?sort=random", "sort"],
    ["a search term over 100 characters", `?q=${"x".repeat(101)}`, "q"],
    ["a repeated parameter", "?q=a&q=b", "q"],
  ])("rejects %s with a 400 naming the field", async (_, query, field) => {
    const res = await app.inject({ method: "GET", url: `/personas${query}` });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.fieldErrors).toHaveProperty(field);
  });
});

describe("GET /personas/:id", () => {
  it("returns one persona", async () => {
    const res = await app.inject({ method: "GET", url: "/personas/p-002" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ id: "p-002", name: "Zero-Day Zara" });
  });

  it("returns 404 for an unknown persona", async () => {
    const res = await app.inject({ method: "GET", url: "/personas/p-999" });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ error: "Persona not found" });
  });
});

describe("GET /health", () => {
  it("reports ok", async () => {
    const res = await app.inject({ method: "GET", url: "/health" });
    expect(res.json()).toEqual({ status: "ok" });
  });
});
