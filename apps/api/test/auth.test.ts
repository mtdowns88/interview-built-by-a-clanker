import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "../src/db.js";
import {
  bearer,
  makeApp,
  signToken,
  signUp,
  uniqueEmail,
} from "./helpers.js";

let app: FastifyInstance;
beforeAll(async () => {
  app = await makeApp();
});
afterAll(() => app.close());

const register = (payload: unknown) =>
  app.inject({ method: "POST", url: "/auth/register", payload: payload as object });
const login = (payload: unknown) =>
  app.inject({ method: "POST", url: "/auth/login", payload: payload as object });

describe("POST /auth/register", () => {
  it("creates a user and returns a token and public profile", async () => {
    const email = uniqueEmail("reg");
    const res = await register({ username: "alice", email, password: "secret1" });

    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.token).toEqual(expect.any(String));
    expect(body.user).toEqual({
      id: expect.stringMatching(/^user-[0-9a-f-]{36}$/),
      username: "alice",
      email,
    });
    expect(body.user).not.toHaveProperty("passwordHash");
  });

  it("normalizes the email: trims and lowercases it", async () => {
    const local = uniqueEmail("MiXeD").replace("@example.com", "");
    const res = await register({
      username: "bob",
      email: `  ${local}@Example.COM `,
      password: "secret1",
    });
    expect(res.statusCode).toBe(201);
    expect(res.json().user.email).toBe(`${local.toLowerCase()}@example.com`);
  });

  it("stores a salted hash, never the password", async () => {
    const { user } = await signUp(app, { password: "hunter22" });
    const stored = db.users.getById(user.id)!;
    expect(stored.passwordHash).not.toContain("hunter22");
    expect(stored.passwordHash).toMatch(/^[0-9a-f]{32}:[0-9a-f]{128}$/);

    // Same password, different salt => different hash.
    const other = await signUp(app, { password: "hunter22" });
    expect(db.users.getById(other.user.id)!.passwordHash).not.toBe(
      stored.passwordHash,
    );
  });

  it.each([
    ["username too short", { username: "ab" }, "username"],
    ["username too long", { username: "x".repeat(31) }, "username"],
    ["invalid email", { email: "not-an-email" }, "email"],
    ["password too short", { password: "12345" }, "password"],
    ["password over 128 characters", { password: "x".repeat(129) }, "password"],
  ])("rejects %s with a 400 naming the field", async (_, override, field) => {
    const res = await register({
      username: "valid",
      email: uniqueEmail(),
      password: "secret1",
      ...override,
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.fieldErrors).toHaveProperty(field);
  });

  it("rejects a request with no body", async () => {
    const res = await app.inject({ method: "POST", url: "/auth/register" });
    expect(res.statusCode).toBe(400);
  });

  it("rejects an email that is already registered, ignoring case", async () => {
    const { email } = await signUp(app);
    const res = await register({
      username: "dupe",
      email: email.toUpperCase(),
      password: "secret1",
    });
    expect(res.statusCode).toBe(409);
    expect(res.json()).toEqual({ error: "Email already registered" });
  });

  it("creates only one account when the same email signs up concurrently", async () => {
    const email = uniqueEmail("race");
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        register({ username: "racer", email, password: "secret1" }),
      ),
    );
    const codes = results.map((r) => r.statusCode).sort();
    expect(codes).toEqual([201, 409, 409, 409, 409]);
    expect(db.users.getByEmail(email)).toBeDefined();
  });
});

describe("POST /auth/login", () => {
  it("returns a token and the full profile, including username", async () => {
    const { email, password, user } = await signUp(app, { username: "carol" });
    const res = await login({ email, password });
    expect(res.statusCode).toBe(200);
    expect(res.json().user).toEqual(user);
    expect(res.json().token).toEqual(expect.any(String));
  });

  it("accepts the email in any case", async () => {
    const { email, password } = await signUp(app);
    const res = await login({ email: email.toUpperCase(), password });
    expect(res.statusCode).toBe(200);
  });

  it("rejects a wrong password", async () => {
    const { email } = await signUp(app);
    const res = await login({ email, password: "wrong-password" });
    expect(res.statusCode).toBe(401);
    expect(res.json()).toEqual({ error: "Invalid email or password" });
  });

  it("rejects an unknown email with the same message", async () => {
    const res = await login({ email: uniqueEmail("ghost"), password: "secret1" });
    expect(res.statusCode).toBe(401);
    expect(res.json()).toEqual({ error: "Invalid email or password" });
  });

  it("rejects a malformed body", async () => {
    const res = await login({ email: "nope" });
    expect(res.statusCode).toBe(400);
  });

  it("accepts a password of exactly 128 characters", async () => {
    const password = "p".repeat(128);
    const { email } = await signUp(app, { password });
    expect((await login({ email, password })).statusCode).toBe(200);
  });

  it("rejects an oversized password without hashing it", async () => {
    const { email } = await signUp(app);
    const res = await login({ email, password: "x".repeat(900_000) });
    expect(res.statusCode).toBe(400);
  });

  it("takes about as long for an unknown email as for a wrong password", async () => {
    // Otherwise response time reveals which emails have accounts.
    const { email } = await signUp(app);
    const time = async (payload: object) => {
      const start = performance.now();
      await login(payload);
      return performance.now() - start;
    };
    const median = async (payload: object) => {
      const samples: number[] = [];
      for (let i = 0; i < 7; i++) samples.push(await time(payload));
      return samples.sort((a, b) => a - b)[3];
    };
    await time({ email: uniqueEmail("warmup"), password: "secret1" });

    const known = await median({ email, password: "wrong-password" });
    const unknown = await median({ email: uniqueEmail("ghost"), password: "wrong-password" });
    // Before the fix an unknown email skipped hashing: ~1ms vs ~35ms.
    expect(unknown).toBeGreaterThan(known * 0.5);
  });
});

describe("GET /auth/me and token checks", () => {
  const me = (headers?: Record<string, string>) =>
    app.inject({ method: "GET", url: "/auth/me", headers });

  it("returns the signed-in user", async () => {
    const { headers, user } = await signUp(app);
    const res = await me(headers);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual(user);
  });

  it("rejects a request with no token", async () => {
    expect((await me()).statusCode).toBe(401);
  });

  it("rejects a malformed token", async () => {
    expect((await me(bearer("garbage"))).statusCode).toBe(401);
  });

  it("rejects a token signed with a different secret", async () => {
    const { user } = await signUp(app);
    const forged = signToken({ id: user.id, email: user.email }, "other-secret");
    expect((await me(bearer(forged))).statusCode).toBe(401);
  });

  it("rejects an expired token", async () => {
    const { user } = await signUp(app);
    const past = Math.floor(Date.now() / 1000) - 3600;
    const expired = signToken({
      id: user.id,
      email: user.email,
      iat: past - 60,
      exp: past,
    });
    expect((await me(bearer(expired))).statusCode).toBe(401);
  });

  it("rejects a valid token whose user no longer exists", async () => {
    const token = signToken({ id: "user-does-not-exist", email: "x@example.com" });
    expect((await me(bearer(token))).statusCode).toBe(401);
  });

  it("rejects a token whose ID now belongs to a different email", async () => {
    // e.g. a token issued before the data file was reset and the ID reused.
    const { user } = await signUp(app);
    const token = signToken({ id: user.id, email: "someone-else@example.com" });
    expect((await me(bearer(token))).statusCode).toBe(401);
  });

  it("issues tokens that expire in 7 days", async () => {
    const { token } = await signUp(app);
    const payload = JSON.parse(
      Buffer.from(token.split(".")[1], "base64url").toString(),
    );
    expect(payload.exp - payload.iat).toBe(7 * 24 * 60 * 60);
  });
});
