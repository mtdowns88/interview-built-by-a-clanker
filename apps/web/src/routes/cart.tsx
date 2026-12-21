import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useRef } from "react";
import { api } from "~/lib/api";
import { useAuth } from "~/lib/auth";
import { queryClient } from "~/lib/queryClient";
import { CartItem } from "~/components/CartItem";
import { ActionError, ErrorMessage } from "~/components/ErrorMessage";
import type { Cart } from "@acme/shared";

export const Route = createFileRoute("/cart")({
  component: CartPage,
});

function CartPage() {
  const { user, isLoading: authLoading } = useAuth();
  const navigate = useNavigate();

  const { data: cart, isLoading, error, refetch } = useQuery({
    queryKey: ["cart"],
    queryFn: () => api.get<Cart>("/cart"),
    enabled: !!user,
  });

  // Quantities are sent as absolute values computed from what's on screen, so
  // only one cart change may be in flight at a time. `isPending` alone isn't
  // enough: it only disables the buttons after a re-render, and clicks that
  // arrive before that would all build on the same stale quantity. The ref
  // is checked and set synchronously, so those extra clicks are dropped.
  const inFlight = useRef(false);
  const release = () => {
    inFlight.current = false;
  };
  const runExclusive = (fn: () => void) => {
    if (inFlight.current) return;
    inFlight.current = true;
    fn();
  };

  // The API responds with the updated cart, so write it straight into the cache
  // rather than invalidating: there's no window where the UI shows a stale
  // quantity that the next click would build on.
  const updateQuantity = useMutation({
    mutationFn: ({ itemId, quantity }: { itemId: string; quantity: number }) =>
      api.put<Cart>(`/cart/${itemId}`, { quantity }),
    onSuccess: (updated) => {
      queryClient.setQueryData(["cart"], updated);
    },
    onSettled: release,
  });

  const removeItem = useMutation({
    mutationFn: (itemId: string) => api.delete<Cart>(`/cart/${itemId}`),
    onSuccess: (updated) => {
      queryClient.setQueryData(["cart"], updated);
    },
    onSettled: release,
  });

  const isUpdating = updateQuantity.isPending || removeItem.isPending;

  // Show whichever cart change failed most recently.
  const actionError =
    updateQuantity.submittedAt >= removeItem.submittedAt
      ? { action: "update quantity", error: updateQuantity.error }
      : { action: "remove item", error: removeItem.error };

  // Still checking a saved token: don't flash the signed-out state.
  if (authLoading) {
    return <div className="animate-pulse h-64 bg-gray-100 rounded-xl" />;
  }

  if (!user) {
    return (
      <div className="text-center py-16">
        <h2 className="text-2xl font-bold text-gray-900 mb-2">
          Sign in to view your cart
        </h2>
        <Link
          to="/login"
          className="text-indigo-600 hover:text-indigo-700 font-medium"
        >
          Go to sign in
        </Link>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="animate-pulse space-y-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="bg-white rounded-xl border p-6 h-24" />
        ))}
      </div>
    );
  }

  // A failed load isn't an empty cart. (If a background refresh fails while a
  // cart is already showing, keep showing it.)
  if (error && !cart) {
    return (
      <ErrorMessage
        title="Couldn't load your cart"
        error={error}
        onRetry={() => refetch()}
      />
    );
  }

  if (!cart || cart.items.length === 0) {
    return (
      <div className="text-center py-16">
        <h2 className="text-2xl font-bold text-gray-900 mb-2">
          Your cart is empty
        </h2>
        <p className="text-gray-600 mb-4">
          Browse our personas and add some to your cart.
        </p>
        <Link
          to="/"
          className="text-indigo-600 hover:text-indigo-700 font-medium"
        >
          Browse personas
        </Link>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-3xl font-bold text-gray-900 mb-8">Your Cart</h1>

      <ActionError action={actionError.action} error={actionError.error} />

      <div className="flex flex-col lg:flex-row gap-8">
        <div className="flex-1 space-y-4">
          {cart.items.map((item) => (
            <CartItem
              key={item.id}
              item={item}
              onUpdateQuantity={(quantity) =>
                runExclusive(() =>
                  updateQuantity.mutate({ itemId: item.id, quantity }),
                )
              }
              onRemove={() => runExclusive(() => removeItem.mutate(item.id))}
              disabled={isUpdating}
            />
          ))}
        </div>

        <div className="lg:w-80">
          <div className="bg-white rounded-xl border border-gray-200 p-6 sticky top-24">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">
              Order Summary
            </h3>
            <div className="space-y-2 mb-4">
              {cart.items.map((item) => (
                <div key={item.id} className="flex justify-between text-sm">
                  <span className="text-gray-600">
                    {item.persona.name} x{item.quantity}
                  </span>
                  <span className="text-gray-900">
                    ${(item.persona.price * item.quantity).toFixed(2)}
                  </span>
                </div>
              ))}
            </div>
            <div className="border-t pt-4 flex justify-between items-center">
              <span className="text-lg font-semibold text-gray-900">Total</span>
              <span className="text-lg font-bold text-gray-900">
                ${cart.total.toFixed(2)}
              </span>
            </div>
            <button
              onClick={() => navigate({ to: "/checkout" })}
              className="mt-6 w-full bg-indigo-600 text-white py-3 rounded-lg font-medium hover:bg-indigo-700 transition-colors"
            >
              Proceed to Checkout
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
