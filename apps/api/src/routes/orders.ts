import type { FastifyInstance } from "fastify";
import type { Order } from "@acme/shared";
import { db } from "../db.js";
import { authenticate } from "../middleware/auth.js";

export async function orderRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);

  // The signed-in user's orders, newest first.
  app.get("/orders", async (request) => {
    const { id: userId } = request.user as { id: string };
    const orders: Order[] = db.orders
      .getByUserId(userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return { orders };
  });
}
