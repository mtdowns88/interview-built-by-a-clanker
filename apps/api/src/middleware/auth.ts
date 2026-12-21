import type { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import { db } from "../db.js";

export async function authenticate(
  request: FastifyRequest,
  reply: FastifyReply
) {
  try {
    await request.jwtVerify();
  } catch {
    // Return the reply so Fastify stops here instead of running the handler.
    return reply.status(401).send({ error: "Unauthorized" });
  }

  // A valid signature only proves we issued the token. Also require that the
  // account it was issued for still exists, so a token outliving its user
  // (e.g. after the data file is reset) can't act as someone else.
  const { id, email } = request.user as { id?: string; email?: string };
  const user = id ? db.users.getById(id) : undefined;
  if (!user || user.email !== email) {
    return reply.status(401).send({ error: "Unauthorized" });
  }
}

export function registerAuthHook(app: FastifyInstance) {
  app.decorate("authenticate", authenticate);
}
