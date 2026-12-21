import type { FastifyInstance } from "fastify";
import type { Cart } from "@acme/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { makeApp, signUp, type TestUser } from "./helpers.js";

let app: FastifyInstance;
beforeAll(async () => {
  app = await makeApp();
});
afterAll(() => app.close());

const getCart = async (u: TestUser) => {
  const res = await app.inject({ method: "GET", url: "/cart", headers: u.headers });
  expect(res.statusCode).toBe(200);
  return res.json<Cart>();
};
const add = (u: TestUser, payload: unknown) =>
  app.inject({ method: "POST", url: "/cart", headers: u.headers, payload: payload as object });
const update = (u: TestUser, itemId: string, payload: unknown) =>
  app.inject({ method: "PUT", url: `/cart/${itemId}`, headers: u.headers, payload: payload as object });
const remove = (u: TestUser, itemId: string) =>
  app.inject({ method: "DELETE", url: `/cart/${itemId}`, headers: u.headers });

describe("cart auth", () => {
  it.each([
    ["GET", "/cart"],
    ["POST", "/cart"],
    ["PUT", "/cart/cart-1"],
    ["DELETE", "/cart/cart-1"],
  ] as const)("%s %s requires a token", async (method, url) => {
    const res = await app.inject({ method, url });
    expect(res.statusCode).toBe(401);
  });
});

describe("cart", () => {
  it("starts empty", async () => {
    const u = await signUp(app);
    expect(await getCart(u)).toEqual({ items: [], total: 0 });
  });

  it("adds an item with its persona embedded and returns the cart", async () => {
    const u = await signUp(app);
    const res = await add(u, { personaId: "p-001", quantity: 2 });
    expect(res.statusCode).toBe(200);
    const cart = res.json<Cart>();
    expect(cart.items).toHaveLength(1);
    expect(cart.items[0]).toMatchObject({
      personaId: "p-001",
      quantity: 2,
      persona: { id: "p-001", price: 49.99 },
    });
    expect(cart.total).toBe(99.98);
  });

  it("defaults the quantity to 1", async () => {
    const u = await signUp(app);
    const cart = (await add(u, { personaId: "p-003" })).json<Cart>();
    expect(cart.items[0].quantity).toBe(1);
  });

  it("merges repeat adds of the same persona into one line", async () => {
    const u = await signUp(app);
    await add(u, { personaId: "p-001", quantity: 1 });
    const cart = (await add(u, { personaId: "p-001", quantity: 2 })).json<Cart>();
    expect(cart.items).toHaveLength(1);
    expect(cart.items[0].quantity).toBe(3);
  });

  it("rounds the total to cents", async () => {
    const u = await signUp(app);
    // 3 × 49.99 is 149.97000000000003 in floating point.
    const cart = (await add(u, { personaId: "p-001", quantity: 3 })).json<Cart>();
    expect(cart.total).toBe(149.97);
  });

  it.each([
    ["quantity 0", { personaId: "p-001", quantity: 0 }],
    ["negative quantity", { personaId: "p-001", quantity: -1 }],
    ["fractional quantity", { personaId: "p-001", quantity: 1.5 }],
    ["quantity as a string", { personaId: "p-001", quantity: "2" }],
    ["missing personaId", { quantity: 1 }],
  ])("rejects %s with a 400", async (_, payload) => {
    const u = await signUp(app);
    expect((await add(u, payload)).statusCode).toBe(400);
    expect((await getCart(u)).items).toEqual([]);
  });

  it("returns 404 for an unknown persona", async () => {
    const u = await signUp(app);
    const res = await add(u, { personaId: "p-999" });
    expect(res.statusCode).toBe(404);
  });

  it("accepts the maximum quantity, 99", async () => {
    const u = await signUp(app);
    expect((await add(u, { personaId: "p-001", quantity: 99 })).statusCode).toBe(200);
  });

  it("rejects a quantity over 99", async () => {
    const u = await signUp(app);
    expect((await add(u, { personaId: "p-001", quantity: 100 })).statusCode).toBe(400);
    expect((await getCart(u)).items).toEqual([]);
  });

  it("rejects an add that would take an existing line over 99", async () => {
    const u = await signUp(app);
    await add(u, { personaId: "p-001", quantity: 98 });
    const res = await add(u, { personaId: "p-001", quantity: 2 });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toMatch(/at most 99/);
    expect((await getCart(u)).items[0].quantity).toBe(98);
    // Topping up exactly to the limit still works.
    expect((await add(u, { personaId: "p-001", quantity: 1 })).statusCode).toBe(200);
  });

  it("rejects updating a quantity to over 99", async () => {
    const u = await signUp(app);
    const itemId = (await add(u, { personaId: "p-002" })).json<Cart>().items[0].id;
    expect((await update(u, itemId, { quantity: 100 })).statusCode).toBe(400);
  });

  it("updates a quantity", async () => {
    const u = await signUp(app);
    const itemId = (await add(u, { personaId: "p-002" })).json<Cart>().items[0].id;
    const res = await update(u, itemId, { quantity: 4 });
    expect(res.statusCode).toBe(200);
    expect(res.json<Cart>().items[0].quantity).toBe(4);
    expect(res.json<Cart>().total).toBe(359.96);
  });

  it("rejects updating to quantity 0", async () => {
    const u = await signUp(app);
    const itemId = (await add(u, { personaId: "p-002" })).json<Cart>().items[0].id;
    expect((await update(u, itemId, { quantity: 0 })).statusCode).toBe(400);
    expect((await getCart(u)).items[0].quantity).toBe(1);
  });

  it("returns 404 when updating an unknown item", async () => {
    const u = await signUp(app);
    expect((await update(u, "cart-nope", { quantity: 2 })).statusCode).toBe(404);
  });

  it("removes an item", async () => {
    const u = await signUp(app);
    const itemId = (await add(u, { personaId: "p-004" })).json<Cart>().items[0].id;
    const res = await remove(u, itemId);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ items: [], total: 0 });
  });

  it("returns 404 when removing an unknown item", async () => {
    const u = await signUp(app);
    expect((await remove(u, "cart-nope")).statusCode).toBe(404);
  });
});

describe("cart isolation between users", () => {
  it("keeps each user's cart separate", async () => {
    const alice = await signUp(app);
    const bob = await signUp(app);
    await add(alice, { personaId: "p-001" });
    expect((await getCart(bob)).items).toEqual([]);
  });

  it("does not let one user update another user's item", async () => {
    const alice = await signUp(app);
    const mallory = await signUp(app);
    const itemId = (await add(alice, { personaId: "p-001" })).json<Cart>().items[0].id;

    expect((await update(mallory, itemId, { quantity: 9 })).statusCode).toBe(404);
    expect((await getCart(alice)).items[0].quantity).toBe(1);
  });

  it("does not let one user delete another user's item", async () => {
    const alice = await signUp(app);
    const mallory = await signUp(app);
    const itemId = (await add(alice, { personaId: "p-001" })).json<Cart>().items[0].id;

    expect((await remove(mallory, itemId)).statusCode).toBe(404);
    expect((await getCart(alice)).items).toHaveLength(1);
  });
});
