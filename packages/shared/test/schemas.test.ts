import { describe, expect, it } from "vitest";
import {
  addFavoriteSchema,
  addToCartSchema,
  checkoutSchema,
  loginSchema,
  MAX_CART_QUANTITY,
  MAX_PASSWORD_LENGTH,
  personaFilterSchema,
  registerSchema,
  updateCartItemSchema,
} from "../src/index.js";

const ok = (result: { success: boolean }) => expect(result.success).toBe(true);
const fails = (result: { success: boolean }) => expect(result.success).toBe(false);

describe("registerSchema", () => {
  const valid = { username: "alice", email: "alice@example.com", password: "secret1" };

  it("accepts a valid sign-up", () => {
    expect(registerSchema.parse(valid)).toEqual(valid);
  });

  it("trims and lowercases the email", () => {
    const parsed = registerSchema.parse({ ...valid, email: "  Alice@Example.COM " });
    expect(parsed.email).toBe("alice@example.com");
  });

  it.each([
    ["username of 2 characters", { username: "ab" }],
    ["username of 31 characters", { username: "a".repeat(31) }],
    ["invalid email", { email: "alice" }],
    ["password of 5 characters", { password: "12345" }],
    ["password over the maximum", { password: "x".repeat(MAX_PASSWORD_LENGTH + 1) }],
  ])("rejects a %s", (_, override) => {
    fails(registerSchema.safeParse({ ...valid, ...override }));
  });

  it("accepts the length limits exactly", () => {
    ok(registerSchema.safeParse({ ...valid, username: "abc" }));
    ok(registerSchema.safeParse({ ...valid, username: "a".repeat(30) }));
    ok(registerSchema.safeParse({ ...valid, password: "123456" }));
    ok(registerSchema.safeParse({ ...valid, password: "x".repeat(MAX_PASSWORD_LENGTH) }));
  });
});

describe("loginSchema", () => {
  it("normalizes the email the same way as sign-up", () => {
    expect(loginSchema.parse({ email: " BOB@x.io", password: "p" }).email).toBe("bob@x.io");
  });

  it("caps password length", () => {
    fails(loginSchema.safeParse({ email: "a@b.co", password: "x".repeat(MAX_PASSWORD_LENGTH + 1) }));
  });
});

describe("cart schemas", () => {
  it("defaults the quantity to 1", () => {
    expect(addToCartSchema.parse({ personaId: "p-001" })).toEqual({ personaId: "p-001", quantity: 1 });
  });

  it.each([0, -1, 1.5, MAX_CART_QUANTITY + 1])("rejects quantity %s", (quantity) => {
    fails(addToCartSchema.safeParse({ personaId: "p-001", quantity }));
    fails(updateCartItemSchema.safeParse({ quantity }));
  });

  it("accepts the maximum quantity", () => {
    ok(updateCartItemSchema.safeParse({ quantity: MAX_CART_QUANTITY }));
  });

  it("rejects a string quantity (no coercion from JSON)", () => {
    fails(updateCartItemSchema.safeParse({ quantity: "2" }));
  });
});

describe("addFavoriteSchema", () => {
  it("requires a non-empty personaId", () => {
    ok(addFavoriteSchema.safeParse({ personaId: "p-001" }));
    fails(addFavoriteSchema.safeParse({ personaId: "" }));
    fails(addFavoriteSchema.safeParse({}));
    fails(addFavoriteSchema.safeParse(undefined));
  });
});

describe("checkoutSchema", () => {
  it("accepts a name and email", () => {
    ok(checkoutSchema.safeParse({ name: "Ada", email: "ada@example.com" }));
  });

  it("trims the name and email", () => {
    expect(checkoutSchema.parse({ name: "  Ada Lovelace ", email: " ada@example.com " })).toEqual({
      name: "Ada Lovelace",
      email: "ada@example.com",
    });
  });

  it.each([
    ["an empty name", { name: "", email: "ada@example.com" }],
    ["a name of only spaces", { name: "   ", email: "ada@example.com" }],
    ["a name over 100 characters", { name: "A".repeat(101), email: "ada@example.com" }],
    ["an invalid email", { name: "Ada", email: "ada" }],
  ])("rejects %s", (_, input) => {
    fails(checkoutSchema.safeParse(input));
  });
});

describe("personaFilterSchema (query-string input)", () => {
  it("accepts no filters", () => {
    expect(personaFilterSchema.parse({})).toEqual({});
  });

  it("coerces prices from text", () => {
    expect(personaFilterSchema.parse({ minPrice: "10", maxPrice: "49.99" })).toEqual({
      minPrice: 10,
      maxPrice: 49.99,
    });
  });

  it("treats a blank price as not set", () => {
    expect(personaFilterSchema.parse({ minPrice: "", maxPrice: "" })).toEqual({});
  });

  it("allows a zero price", () => {
    expect(personaFilterSchema.parse({ minPrice: "0" })).toEqual({ minPrice: 0 });
  });

  it.each([
    ["minPrice", "abc"],
    ["minPrice", "-1"],
    ["maxPrice", "Infinity"],
    ["specialty", "Cooking"],
    ["tier", "Gold"],
    ["sort", "newest"],
    ["q", "x".repeat(101)],
  ])("rejects %s=%s", (key, value) => {
    fails(personaFilterSchema.safeParse({ [key]: value }));
  });
});
