import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { api } from "~/lib/api";
import { useAuth } from "~/lib/auth";
import type { Order } from "@acme/shared";
import { ErrorMessage } from "~/components/ErrorMessage";

export const Route = createFileRoute("/orders")({
  component: OrdersPage,
});

const dateFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

function OrdersPage() {
  const { user, isLoading: authLoading } = useAuth();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["orders"],
    queryFn: () => api.get<{ orders: Order[] }>("/orders"),
    enabled: !!user,
  });

  // Still checking a saved token: don't flash the signed-out state.
  if (authLoading) {
    return <div className="animate-pulse h-64 bg-gray-100 rounded-xl" />;
  }

  if (!user) {
    return (
      <div className="text-center py-16">
        <h2 className="text-2xl font-bold text-gray-900 mb-2">
          Sign in to view your orders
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
      <div className="space-y-4">
        {Array.from({ length: 2 }).map((_, i) => (
          <div
            key={i}
            className="bg-white rounded-xl border p-6 animate-pulse h-40"
          />
        ))}
      </div>
    );
  }

  // Keep showing orders if only a background refresh failed.
  if (error && !data) {
    return (
      <ErrorMessage
        title="Couldn't load your orders"
        error={error}
        onRetry={() => refetch()}
      />
    );
  }

  const orders = data?.orders ?? [];

  return (
    <div className="max-w-3xl mx-auto">
      <h1 className="text-3xl font-bold text-gray-900 mb-8">Your Orders</h1>

      {orders.length === 0 ? (
        <div className="text-center py-16">
          <p className="text-gray-500 text-lg mb-4">
            You haven't placed any orders yet.
          </p>
          <Link
            to="/"
            className="text-indigo-600 hover:text-indigo-700 font-medium"
          >
            Browse personas
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          {orders.map((order) => (
            <OrderCard key={order.id} order={order} />
          ))}
        </div>
      )}
    </div>
  );
}

function OrderCard({ order }: { order: Order }) {
  return (
    <section
      aria-labelledby={`${order.id}-title`}
      className="bg-white rounded-xl border border-gray-200 overflow-hidden"
    >
      <header className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-6 py-4 bg-gray-50 border-b border-gray-200">
        <div>
          <h2
            id={`${order.id}-title`}
            className="font-mono text-sm font-semibold text-gray-900"
          >
            {order.id}
          </h2>
          <time dateTime={order.createdAt} className="text-sm text-gray-500">
            {dateFormat.format(new Date(order.createdAt))}
          </time>
        </div>
        <p className="text-lg font-bold text-gray-900">
          ${order.total.toFixed(2)}
        </p>
      </header>

      {/* Prices come from the snapshot taken when the order was placed. */}
      <ul className="divide-y divide-gray-100">
        {order.items.map((item) => (
          <li key={item.id} className="flex items-center gap-4 px-6 py-4">
            <img
              src={item.persona.avatarUrl}
              alt=""
              className="w-12 h-12 rounded-lg bg-gray-100 flex-shrink-0"
            />
            <div className="flex-1 min-w-0">
              <Link
                to="/personas/$personaId"
                params={{ personaId: item.personaId }}
                className="font-medium text-gray-900 hover:text-indigo-600 transition-colors"
              >
                {item.persona.name}
              </Link>
              <p className="text-sm text-gray-500">
                {item.quantity} × ${item.persona.price.toFixed(2)}/mo
              </p>
            </div>
            <p className="font-medium text-gray-900">
              ${(item.persona.price * item.quantity).toFixed(2)}
            </p>
          </li>
        ))}
      </ul>

      <footer className="px-6 py-3 border-t border-gray-100 text-sm text-gray-500">
        Placed by {order.customerName} · {order.customerEmail}
      </footer>
    </section>
  );
}
