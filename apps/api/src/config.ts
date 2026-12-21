export interface Config {
  port: number;
  host: string;
  /** Allowed browser origins: an explicit list, or a pattern in development. */
  corsOrigin: string[] | RegExp;
  jwtSecret: string;
}

// Unset CORS_ORIGIN in development: allow the web app from any loopback
// address and port (localhost, 127.0.0.1, [::1]), however it's opened.
export const LOOPBACK_ORIGIN =
  /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

const DEV_JWT_SECRET = "agentic-personas-dev-secret";

/**
 * Read settings from the environment. Throws if a production deployment is
 * missing a setting that has only an unsafe development default.
 */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const isProduction = env.NODE_ENV === "production";

  // CORS_ORIGIN: comma-separated list, e.g. "https://a.example,https://b.example".
  const corsOrigins = env.CORS_ORIGIN?.split(",")
    .map((o) => o.trim())
    .filter(Boolean);
  if (!corsOrigins?.length && isProduction) {
    throw new Error("CORS_ORIGIN must be set in production");
  }

  if (!env.JWT_SECRET && isProduction) {
    throw new Error("JWT_SECRET must be set in production");
  }

  const port = Number(env.PORT ?? 3001);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`PORT must be a port number, got "${env.PORT}"`);
  }

  return {
    port,
    host: env.HOST ?? "0.0.0.0",
    corsOrigin: corsOrigins?.length ? corsOrigins : LOOPBACK_ORIGIN,
    jwtSecret: env.JWT_SECRET ?? DEV_JWT_SECRET,
  };
}
