import { z } from "zod";
import { personaSchema } from "./persona.js";

/** Most copies of one persona a cart may hold. */
export const MAX_CART_QUANTITY = 99;

const quantitySchema = z.number().int().min(1).max(MAX_CART_QUANTITY);

export const cartItemSchema = z.object({
  id: z.string(),
  personaId: z.string(),
  persona: personaSchema,
  quantity: z.number().int().min(1),
});

export type CartItem = z.infer<typeof cartItemSchema>;

export const addToCartSchema = z.object({
  personaId: z.string(),
  quantity: quantitySchema.default(1),
});

export type AddToCartInput = z.infer<typeof addToCartSchema>;

export const updateCartItemSchema = z.object({
  quantity: quantitySchema,
});

export type UpdateCartItemInput = z.infer<typeof updateCartItemSchema>;

export interface Cart {
  items: CartItem[];
  total: number;
}
