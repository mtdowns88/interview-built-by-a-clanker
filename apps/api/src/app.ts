import Fastify, { type FastifyServerOptions } from "fastify";
import cors from "@fastify/cors";
import jwt from "@fastify/jwt";
import type { Config } from "./config.js";
import { personaRoutes } from "./routes/personas.js";
import { authRoutes } from "./routes/auth.js";
import { cartRoutes } from "./routes/cart.js";
import { favoriteRoutes } from "./routes/favorites.js";
import { checkoutRoutes } from "./routes/checkout.js";
import { orderRoutes } from "./routes/orders.js";

/** Build the API without starting a server, so tests can drive it directly. */
export async function buildApp(
  config: Pick<Config, "corsOrigin" | "jwtSecret">,
  options: FastifyServerOptions = {},
) {
  const app = Fastify(options);

  await app.register(cors, {
    origin: config.corsOrigin,
    // Auth uses a bearer token in the Authorization header, not cookies, so
    // credentialed CORS isn't needed.
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  });
  await app.register(jwt, {
    secret: config.jwtSecret,
    sign: { expiresIn: "7d" },
  });

  await app.register(personaRoutes);
  await app.register(authRoutes);
  await app.register(cartRoutes);
  await app.register(favoriteRoutes);
  await app.register(checkoutRoutes);
  await app.register(orderRoutes);

  app.get("/health", async () => ({ status: "ok" }));

  return app;
}
