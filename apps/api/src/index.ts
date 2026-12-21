import Fastify from "fastify";
import cors from "@fastify/cors";
import jwt from "@fastify/jwt";
import { personaRoutes } from "./routes/personas.js";
import { authRoutes } from "./routes/auth.js";
import { cartRoutes } from "./routes/cart.js";
import { favoriteRoutes } from "./routes/favorites.js";
import { checkoutRoutes } from "./routes/checkout.js";
import { orderRoutes } from "./routes/orders.js";

const isProduction = process.env.NODE_ENV === "production";
const port = Number(process.env.PORT ?? 3001);
const host = process.env.HOST ?? "0.0.0.0";

// CORS_ORIGIN: comma-separated list of allowed browser origins,
// e.g. "https://shop.example.com,https://staging.example.com".
// Unset in development: allow the web app from any loopback address and port
// (localhost, 127.0.0.1, [::1]), so the dev server works however it's opened.
const LOOPBACK_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;
const corsOrigins = process.env.CORS_ORIGIN?.split(",")
  .map((o) => o.trim())
  .filter(Boolean);
if (!corsOrigins?.length && isProduction) {
  throw new Error("CORS_ORIGIN must be set in production");
}

const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret && isProduction) {
  throw new Error("JWT_SECRET must be set in production");
}

const app = Fastify({ logger: true });

await app.register(cors, {
  origin: corsOrigins?.length ? corsOrigins : LOOPBACK_ORIGIN,
  // Auth uses a bearer token in the Authorization header, not cookies, so
  // credentialed CORS isn't needed.
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
});
await app.register(jwt, {
  secret: jwtSecret ?? "agentic-personas-dev-secret",
  sign: { expiresIn: "7d" },
});

await app.register(personaRoutes);
await app.register(authRoutes);
await app.register(cartRoutes);
await app.register(favoriteRoutes);
await app.register(checkoutRoutes);
await app.register(orderRoutes);

app.get("/health", async () => ({ status: "ok" }));

try {
  await app.listen({ port, host });
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
