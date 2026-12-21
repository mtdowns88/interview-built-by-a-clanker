import type { FastifyInstance } from "fastify";
import type { Cart, Order } from "@acme/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { makeApp, signUp, type TestUser } from "./helpers.js";

let app: FastifyInstance;
beforeAll(async () => {
  app = await makeApp();
});
afterAll(() => app.close());

const addToCart = (u: TestUser, personaId: string, quantity = 1) =>
  app.inject({
    method: "POST",
    url: "/cart",
    headers: u.headers,
    payload: { personaId, quantity },
  });
const checkout = (u: TestUser, payload: unknown) =>
  app.inject({ method: "POST", url: "/checkout", headers: u.headers, payload: payload as object });
const getCart = async (u: TestUser) =>
  (await app.inject({ method: "GET", url: "/cart", headers: u.headers })).json<Cart>();
const getOrders = async (u: TestUser) => {
  const res = await app.inject({ method: "GET", url: "/orders", headers: u.headers });
  expect(res.statusCode).toBe(200);
  return res.json<{ orders: Order[] }>().orders;
};

const contact = { name: "Ada Lovelace", email: "ada@example.com" };

describe("POST /checkout", () => {
  it("requires a token", async () => {
    const res = await app.inject({ method: "POST", url: "/checkout", payload: contact });
    expect(res.statusCode).toBe(401);
  });

  it("rejects an empty cart", async () => {
    const res = await checkout(await signUp(app), contact);
    expect(res.statusCode).toBe(400);
    expect(res.json()).toEqual({ error: "Cart is empty" });
  });

  it.each([
    ["missing name", { email: "ada@example.com" }],
    ["empty name", { name: "", email: "ada@example.com" }],
    ["blank name", { name: "   ", email: "ada@example.com" }],
    ["invalid email", { name: "Ada", email: "nope" }],
  ])("rejects %s and leaves the cart alone", async (_, payload) => {
    const u = await signUp(app);
    await addToCart(u, "p-001");
    expect((await checkout(u, payload)).statusCode).toBe(400);
    expect((await getCart(u)).items).toHaveLength(1);
    expect(await getOrders(u)).toEqual([]);
  });

  it("creates an order from the cart and empties the cart", async () => {
    const u = await signUp(app);
    await addToCart(u, "p-001", 2);
    await addToCart(u, "p-003", 1);

    const res = await checkout(u, contact);
    expect(res.statusCode).toBe(201);
    const order = res.json<Order>();
    expect(order).toMatchObject({
      id: expect.stringMatching(/^order-\d+$/),
      userId: u.user.id,
      total: 159.97, // 2 × 49.99 + 59.99
      customerName: "Ada Lovelace",
      customerEmail: "ada@example.com",
    });
    expect(new Date(order.createdAt).toISOString()).toBe(order.createdAt);
    expect(order.items.map((i) => [i.personaId, i.quantity])).toEqual([
      ["p-001", 2],
      ["p-003", 1],
    ]);
    // Items carry a snapshot of the persona, including the price paid.
    expect(order.items[0].persona).toMatchObject({ name: "Refactor Rex", price: 49.99 });

    expect(await getCart(u)).toEqual({ items: [], total: 0 });
  });
});

describe("GET /orders", () => {
  it("requires a token", async () => {
    expect((await app.inject({ method: "GET", url: "/orders" })).statusCode).toBe(401);
  });

  it("is empty for a new user", async () => {
    expect(await getOrders(await signUp(app))).toEqual([]);
  });

  it("lists the user's orders, newest first", async () => {
    const u = await signUp(app);
    await addToCart(u, "p-001");
    const first = (await checkout(u, contact)).json<Order>();
    await new Promise((r) => setTimeout(r, 5)); // distinct createdAt
    await addToCart(u, "p-002");
    const second = (await checkout(u, contact)).json<Order>();

    const orders = await getOrders(u);
    expect(orders.map((o) => o.id)).toEqual([second.id, first.id]);
    expect(orders[0]).toEqual(second);
  });

  it("never shows another user's orders", async () => {
    const alice = await signUp(app);
    const bob = await signUp(app);
    await addToCart(alice, "p-001");
    await checkout(alice, contact);
    expect(await getOrders(bob)).toEqual([]);
  });
});
