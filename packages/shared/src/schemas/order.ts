import { z } from "zod";
import { cartItemSchema } from "./cart.js";

// Trim first so a name of only spaces counts as empty.
export const checkoutSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().email(),
});

export type CheckoutInput = z.infer<typeof checkoutSchema>;

export const orderSchema = z.object({
  id: z.string(),
  userId: z.string(),
  items: z.array(cartItemSchema),
  total: z.number(),
  customerName: z.string(),
  customerEmail: z.string(),
  createdAt: z.string(),
});

export type Order = z.infer<typeof orderSchema>;
