import { render, screen } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import {
  RouterProvider,
  createMemoryHistory,
  createRouter,
} from "@tanstack/react-router";
import { vi } from "vitest";
import type { Cart, CartItem, Order, Persona, User } from "@acme/shared";
import { AuthProvider } from "~/lib/auth";
import { queryClient } from "~/lib/queryClient";
import { routeTree } from "~/routeTree.gen";

// ---------- fixtures ----------

export function persona(overrides: Partial<Persona> = {}): Persona {
  return {
    id: "p-001",
    name: "Refactor Rex",
    tagline: "Your legacy code's best friend",
    description: "Cleans up code.",
    avatarUrl: "https://example.com/rex.svg",
    specialty: "Engineering",
    capabilities: ["Refactoring", "Code review", "Testing", "Docs"],
    price: 49.99,
    rating: 4.5,
    reviewCount: 120,
    tier: "Pro",
    ...overrides,
  };
}

export const rex = persona();
export const zara = persona({
  id: "p-002",
  name: "Zero-Day Zara",
  tagline: "Security auditor",
  specialty: "Security",
  capabilities: ["Pen testing"],
  price: 89.99,
  tier: "Enterprise",
});

export const alice: User = { id: "user-1", username: "alice", email: "alice@example.com" };

export function cartOf(...lines: [Persona, number][]): Cart {
  const items: CartItem[] = lines.map(([p, quantity], i) => ({
    id: `cart-${i + 1}`,
    personaId: p.id,
    persona: p,
    quantity,
  }));
  const total = items.reduce((sum, i) => sum + i.persona.price * i.quantity, 0);
  return { items, total: Math.round(total * 100) / 100 };
}

export function order(overrides: Partial<Order> = {}): Order {
  return {
    id: "order-1",
    userId: alice.id,
    items: cartOf([rex, 2]).items,
    total: 99.98,
    customerName: "Alice",
    customerEmail: "alice@example.com",
    createdAt: "2026-03-04T10:00:00.000Z",
    ...overrides,
  };
}

// ---------- fake API ----------

export interface ApiCall {
  method: string;
  path: string;
  body: unknown;
  headers: Record<string, string>;
}

type Reply = { status?: number; body?: unknown } | Error;
type Handler = (call: ApiCall) => Reply | Promise<Reply>;

export const json = (body: unknown, status = 200): Reply => ({ status, body });
export const fail = (status: number, error: unknown): Reply => ({ status, body: { error } });
export const networkError = (): Reply => new TypeError("Failed to fetch");

/**
 * Replace fetch with a router of "METHOD /path" -> handler (path without the
 * query string; `call.path` keeps it). Unmatched requests fail the test loudly.
 */
export function mockApi(routes: Record<string, Handler>) {
  const calls: ApiCall[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(String(input));
    const method = (init.method ?? "GET").toUpperCase();
    const call: ApiCall = {
      method,
      path: url.pathname + url.search,
      body: typeof init.body === "string" ? JSON.parse(init.body) : init.body,
      headers: (init.headers ?? {}) as Record<string, string>,
    };
    calls.push(call);

    const handler = routes[`${method} ${url.pathname}`];
    if (!handler) {
      throw new Error(`Unexpected request: ${method} ${call.path}`);
    }
    const reply = await handler(call);
    if (reply instanceof Error) throw reply;
    return new Response(JSON.stringify(reply.body ?? {}), {
      status: reply.status ?? 200,
      headers: { "Content-Type": "application/json" },
    });
  });
  vi.stubGlobal("fetch", fetchMock);

  return {
    calls,
    fetch: fetchMock,
    /** Calls matching "METHOD /path" (query string ignored). */
    callsTo: (route: string) =>
      calls.filter((c) => `${c.method} ${c.path.split("?")[0]}` === route),
  };
}

/** Routes for a signed-in session: a saved token and a working /auth/me. */
export function signedIn(user: User = alice) {
  localStorage.setItem("auth_token", "test-token");
  return { "GET /auth/me": () => json(user) };
}

/** A promise you resolve from the test, to hold a request in flight. */
export function deferred<T = Reply>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

// ---------- rendering ----------

/** Render the whole app (real routes, auth and query cache) at a URL. */
export function renderApp(url = "/") {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [url] }),
    context: { queryClient },
    defaultPendingMinMs: 0,
  });
  const utils = render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>,
  );
  return { ...utils, router };
}

/** The current location of a router rendered by renderApp. */
export const locationOf = (router: ReturnType<typeof renderApp>["router"]) =>
  router.state.location;

export const main = () => screen.getByRole("main");
