import { createHmac } from "node:crypto";
import type { FastifyInstance } from "fastify";
import type { AuthResponse } from "@acme/shared";
import { buildApp } from "../src/app.js";
import { LOOPBACK_ORIGIN } from "../src/config.js";

export const TEST_SECRET = "test-secret";

export async function makeApp(
  config: { corsOrigin?: string[] | RegExp } = {},
): Promise<FastifyInstance> {
  const app = await buildApp({
    corsOrigin: config.corsOrigin ?? LOOPBACK_ORIGIN,
    jwtSecret: TEST_SECRET,
  });
  await app.ready();
  return app;
}

let counter = 0;
export function uniqueEmail(prefix = "user"): string {
  return `${prefix}-${process.pid}-${++counter}@example.com`;
}

export interface TestUser {
  token: string;
  user: AuthResponse["user"];
  email: string;
  password: string;
  headers: { authorization: string };
}

export async function signUp(
  app: FastifyInstance,
  overrides: { username?: string; email?: string; password?: string } = {},
): Promise<TestUser> {
  const email = overrides.email ?? uniqueEmail();
  const password = overrides.password ?? "secret1";
  const res = await app.inject({
    method: "POST",
    url: "/auth/register",
    payload: { username: overrides.username ?? "tester", email, password },
  });
  if (res.statusCode !== 201) {
    throw new Error(`sign-up failed: ${res.statusCode} ${res.body}`);
  }
  const body = res.json<AuthResponse>();
  return {
    token: body.token,
    user: body.user,
    email,
    password,
    headers: { authorization: `Bearer ${body.token}` },
  };
}

/** Sign an HS256 JWT by hand, to craft tokens the API itself wouldn't issue. */
export function signToken(
  payload: Record<string, unknown>,
  secret = TEST_SECRET,
): string {
  const encode = (obj: object) =>
    Buffer.from(JSON.stringify(obj)).toString("base64url");
  const head = encode({ alg: "HS256", typ: "JWT" });
  const body = encode({ iat: Math.floor(Date.now() / 1000), ...payload });
  const sig = createHmac("sha256", secret)
    .update(`${head}.${body}`)
    .digest("base64url");
  return `${head}.${body}.${sig}`;
}

export const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
