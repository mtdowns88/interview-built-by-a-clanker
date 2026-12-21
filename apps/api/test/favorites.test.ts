import type { FastifyInstance } from "fastify";
import type { Persona } from "@acme/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { makeApp, signUp, type TestUser } from "./helpers.js";

let app: FastifyInstance;
beforeAll(async () => {
  app = await makeApp();
});
afterAll(() => app.close());

const listIds = async (u: TestUser) => {
  const res = await app.inject({ method: "GET", url: "/favorites", headers: u.headers });
  expect(res.statusCode).toBe(200);
  return res.json<{ favorites: Persona[] }>().favorites.map((p) => p.id);
};
const add = (u: TestUser, payload?: unknown) =>
  app.inject({
    method: "POST",
    url: "/favorites",
    headers: u.headers,
    ...(payload === undefined ? {} : { payload: payload as object }),
  });
const remove = (u: TestUser, personaId: string) =>
  app.inject({ method: "DELETE", url: `/favorites/${personaId}`, headers: u.headers });

describe("favorites", () => {
  it.each([
    ["GET", "/favorites"],
    ["POST", "/favorites"],
    ["DELETE", "/favorites/p-001"],
  ] as const)("%s %s requires a token", async (method, url) => {
    expect((await app.inject({ method, url })).statusCode).toBe(401);
  });

  it("starts empty", async () => {
    expect(await listIds(await signUp(app))).toEqual([]);
  });

  it("adds favorites and lists them as full personas", async () => {
    const u = await signUp(app);
    expect((await add(u, { personaId: "p-005" })).json()).toEqual({ success: true });
    await add(u, { personaId: "p-009" });

    const res = await app.inject({ method: "GET", url: "/favorites", headers: u.headers });
    const favorites = res.json<{ favorites: Persona[] }>().favorites;
    expect(favorites.map((p) => p.id)).toEqual(["p-005", "p-009"]);
    expect(favorites[0]).toMatchObject({ name: "Query Quinn", price: 69.99 });
  });

  it("ignores a repeat add of the same persona", async () => {
    const u = await signUp(app);
    await add(u, { personaId: "p-001" });
    expect((await add(u, { personaId: "p-001" })).statusCode).toBe(200);
    expect(await listIds(u)).toEqual(["p-001"]);
  });

  it("rejects a request with no body", async () => {
    const res = await add(await signUp(app));
    expect(res.statusCode).toBe(400);
  });

  it("rejects an empty personaId", async () => {
    const res = await add(await signUp(app), { personaId: "" });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.fieldErrors).toHaveProperty("personaId");
  });

  it("returns 404 for an unknown persona", async () => {
    const res = await add(await signUp(app), { personaId: "p-999" });
    expect(res.statusCode).toBe(404);
  });

  it("removes a favorite", async () => {
    const u = await signUp(app);
    await add(u, { personaId: "p-001" });
    await add(u, { personaId: "p-002" });
    expect((await remove(u, "p-001")).statusCode).toBe(200);
    expect(await listIds(u)).toEqual(["p-002"]);
  });

  it("returns 404 when removing something that isn't a favorite", async () => {
    const u = await signUp(app);
    expect((await remove(u, "p-001")).statusCode).toBe(404);
  });

  it("keeps each user's favorites separate", async () => {
    const alice = await signUp(app);
    const bob = await signUp(app);
    await add(alice, { personaId: "p-001" });
    expect(await listIds(bob)).toEqual([]);
    expect((await remove(bob, "p-001")).statusCode).toBe(404);
    expect(await listIds(alice)).toEqual(["p-001"]);
  });
});
