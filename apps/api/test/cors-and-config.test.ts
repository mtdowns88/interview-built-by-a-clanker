import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { LOOPBACK_ORIGIN, loadConfig } from "../src/config.js";
import { makeApp } from "./helpers.js";

const preflight = (app: FastifyInstance, origin: string, method = "DELETE") =>
  app.inject({
    method: "OPTIONS",
    url: "/cart/cart-1",
    headers: { origin, "access-control-request-method": method },
  });

describe("CORS with the development default", () => {
  let app: FastifyInstance;
  beforeAll(async () => {
    app = await makeApp();
  });
  afterAll(() => app.close());

  it.each([
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://[::1]:5173",
    "http://localhost:4000",
  ])("allows the loopback origin %s", async (origin) => {
    const res = await preflight(app, origin);
    expect(res.headers["access-control-allow-origin"]).toBe(origin);
  });

  it("allows every method the web app uses, including DELETE", async () => {
    const res = await preflight(app, "http://localhost:5173");
    const methods = String(res.headers["access-control-allow-methods"]);
    for (const m of ["GET", "POST", "PUT", "DELETE"]) {
      expect(methods).toContain(m);
    }
  });

  it.each([
    "https://evil.example.com",
    "http://localhost.evil.com",
    "http://192.168.1.20:5173",
  ])("refuses %s", async (origin) => {
    const res = await preflight(app, origin);
    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("does not allow credentialed requests", async () => {
    const res = await preflight(app, "http://localhost:5173");
    expect(res.headers["access-control-allow-credentials"]).toBeUndefined();
  });
});

describe("CORS with an explicit origin list", () => {
  let app: FastifyInstance;
  beforeAll(async () => {
    app = await makeApp({ corsOrigin: ["https://shop.example.com"] });
  });
  afterAll(() => app.close());

  it("allows a listed origin", async () => {
    const res = await preflight(app, "https://shop.example.com");
    expect(res.headers["access-control-allow-origin"]).toBe("https://shop.example.com");
  });

  it("refuses localhost when it isn't listed", async () => {
    const res = await preflight(app, "http://localhost:5173");
    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
  });
});

describe("loadConfig", () => {
  it("has working development defaults", () => {
    expect(loadConfig({})).toEqual({
      port: 3001,
      host: "0.0.0.0",
      corsOrigin: LOOPBACK_ORIGIN,
      jwtSecret: expect.any(String),
    });
  });

  it("reads PORT, HOST and JWT_SECRET", () => {
    const config = loadConfig({ PORT: "4000", HOST: "127.0.0.1", JWT_SECRET: "s3cret" });
    expect(config).toMatchObject({ port: 4000, host: "127.0.0.1", jwtSecret: "s3cret" });
  });

  it("parses a comma-separated CORS_ORIGIN, trimming spaces and blanks", () => {
    const config = loadConfig({ CORS_ORIGIN: " https://a.example , https://b.example ,," });
    expect(config.corsOrigin).toEqual(["https://a.example", "https://b.example"]);
  });

  it.each(["abc", "-1", "70000", "3.5"])("rejects PORT=%s", (port) => {
    expect(() => loadConfig({ PORT: port })).toThrow(/PORT must be a port number/);
  });

  describe("in production", () => {
    const prod = { NODE_ENV: "production" };

    it("requires CORS_ORIGIN", () => {
      expect(() => loadConfig({ ...prod, JWT_SECRET: "s" })).toThrow(
        "CORS_ORIGIN must be set in production",
      );
    });

    it("requires JWT_SECRET", () => {
      expect(() => loadConfig({ ...prod, CORS_ORIGIN: "https://a.example" })).toThrow(
        "JWT_SECRET must be set in production",
      );
    });

    it("starts when both are set", () => {
      const config = loadConfig({
        ...prod,
        CORS_ORIGIN: "https://a.example",
        JWT_SECRET: "s",
      });
      expect(config.corsOrigin).toEqual(["https://a.example"]);
    });
  });
});
