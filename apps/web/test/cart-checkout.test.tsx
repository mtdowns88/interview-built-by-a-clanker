import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { Cart } from "@acme/shared";
import { queryClient } from "~/lib/queryClient";
import {
  cartOf,
  deferred,
  fail,
  json,
  locationOf,
  mockApi,
  networkError,
  order,
  renderApp,
  rex,
  signedIn,
  zara,
} from "./helpers";

const line = (name: string) =>
  screen.getByRole("link", { name }).closest("div.bg-white") as HTMLElement;
const quantityOf = (name: string) =>
  within(line(name)).getByLabelText(/^Quantity/).textContent;

describe("Cart page", () => {
  it("asks a signed-out visitor to sign in", async () => {
    mockApi({});
    renderApp("/cart");
    expect(await screen.findByText("Sign in to view your cart")).toBeInTheDocument();
  });

  it("shows the lines and the total", async () => {
    mockApi({ ...signedIn(), "GET /cart": () => json(cartOf([rex, 2], [zara, 1])) });
    renderApp("/cart");
    await screen.findByRole("heading", { name: "Your Cart" });
    expect(quantityOf("Refactor Rex")).toBe("2");
    expect(screen.getAllByText("$189.97").length).toBeGreaterThan(0); // 2 × 49.99 + 89.99
  });

  it("shows the empty state for an empty cart", async () => {
    mockApi({ ...signedIn(), "GET /cart": () => json({ items: [], total: 0 }) });
    renderApp("/cart");
    expect(await screen.findByText("Your cart is empty")).toBeInTheDocument();
  });

  it("shows an error, not 'empty', when the cart fails to load", async () => {
    let attempt = 0;
    mockApi({
      ...signedIn(),
      "GET /cart": () => (++attempt === 1 ? networkError() : json(cartOf([rex, 1]))),
    });
    renderApp("/cart");
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't load your cart");
    expect(screen.queryByText("Your cart is empty")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "Your Cart" })).toBeInTheDocument();
  });

  it("changes a quantity using the API's updated cart", async () => {
    const api = mockApi({
      ...signedIn(),
      "GET /cart": () => json(cartOf([rex, 2])),
      "PUT /cart/cart-1": (call) => json(cartOf([rex, (call.body as { quantity: number }).quantity])),
    });
    renderApp("/cart");
    await screen.findByRole("heading", { name: "Your Cart" });

    await userEvent.click(screen.getByRole("button", { name: "Increase quantity" }));
    await waitFor(() => expect(quantityOf("Refactor Rex")).toBe("3"));
    expect(api.callsTo("PUT /cart/cart-1")[0].body).toEqual({ quantity: 3 });
  });

  it("sends only one change for a burst of clicks", async () => {
    // Quantities are absolute, so a second click before the first returns
    // would send the same number again and lose an increment.
    const pending = deferred();
    const api = mockApi({
      ...signedIn(),
      "GET /cart": () => json(cartOf([rex, 2])),
      "PUT /cart/cart-1": () => pending.promise,
    });
    renderApp("/cart");
    await screen.findByRole("heading", { name: "Your Cart" });

    const plus = screen.getByRole("button", { name: "Increase quantity" });
    fireEvent.click(plus);
    fireEvent.click(plus);
    fireEvent.click(plus);
    await waitFor(() => expect(plus).toBeDisabled());
    expect(api.callsTo("PUT /cart/cart-1")).toHaveLength(1);

    await act(async () => pending.resolve(json(cartOf([rex, 3]))));
    await waitFor(() => expect(plus).toBeEnabled());
  });

  it("removes a line", async () => {
    mockApi({
      ...signedIn(),
      "GET /cart": () => json(cartOf([rex, 1], [zara, 1])),
      "DELETE /cart/cart-1": () => json({ items: cartOf([zara, 1]).items, total: 89.99 }),
    });
    renderApp("/cart");
    await screen.findByRole("heading", { name: "Your Cart" });
    await userEvent.click(within(line("Refactor Rex")).getByRole("button", { name: "Remove" }));
    await waitFor(() => expect(screen.queryByRole("link", { name: "Refactor Rex" })).toBeNull());
    expect(screen.getByRole("link", { name: "Zero-Day Zara" })).toBeInTheDocument();
  });

  it("explains a failed change and lets the user try again", async () => {
    let attempt = 0;
    mockApi({
      ...signedIn(),
      "GET /cart": () => json(cartOf([rex, 2])),
      "PUT /cart/cart-1": () =>
        ++attempt === 1 ? fail(503, "Service unavailable") : json(cartOf([rex, 3])),
    });
    renderApp("/cart");
    await screen.findByRole("heading", { name: "Your Cart" });

    const plus = screen.getByRole("button", { name: "Increase quantity" });
    await userEvent.click(plus);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't update quantity: Service unavailable",
    );
    expect(quantityOf("Refactor Rex")).toBe("2");

    await waitFor(() => expect(plus).toBeEnabled());
    await userEvent.click(plus);
    await waitFor(() => expect(quantityOf("Refactor Rex")).toBe("3"));
  });

  it("names the most recent failed action", async () => {
    mockApi({
      ...signedIn(),
      "GET /cart": () => json(cartOf([rex, 2])),
      "PUT /cart/cart-1": () => fail(503, "Busy"),
      "DELETE /cart/cart-1": () => fail(503, "Busy"),
    });
    renderApp("/cart");
    await screen.findByRole("heading", { name: "Your Cart" });

    await userEvent.click(screen.getByRole("button", { name: "Increase quantity" }));
    await screen.findByText("Couldn't update quantity: Busy");
    await waitFor(() => expect(screen.getByRole("button", { name: "Remove" })).toBeEnabled());
    await userEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(await screen.findByText("Couldn't remove item: Busy")).toBeInTheDocument();
    expect(screen.queryByText(/Couldn't update quantity/)).toBeNull();
  });

  it("goes to checkout", async () => {
    mockApi({ ...signedIn(), "GET /cart": () => json(cartOf([rex, 1])) });
    const { router } = renderApp("/cart");
    await userEvent.click(await screen.findByRole("button", { name: /checkout/i }));
    await waitFor(() => expect(locationOf(router).pathname).toBe("/checkout"));
  });
});

describe("Checkout page", () => {
  const fillAndSubmit = async (name = "Ada Lovelace", email = "ada@example.com") => {
    await userEvent.type(await screen.findByLabelText("Full Name"), name);
    await userEvent.type(screen.getByLabelText("Email"), email);
    await userEvent.click(screen.getByRole("button", { name: "Place Order" }));
  };

  it("asks a signed-out visitor to sign in", async () => {
    mockApi({});
    renderApp("/checkout");
    expect(await screen.findByText("Sign in to checkout")).toBeInTheDocument();
  });

  it("has nothing to check out with an empty cart", async () => {
    mockApi({ ...signedIn(), "GET /cart": () => json({ items: [], total: 0 }) });
    renderApp("/checkout");
    expect(await screen.findByText("Nothing to checkout")).toBeInTheDocument();
  });

  it("shows an error, not 'nothing to checkout', when the cart fails to load", async () => {
    mockApi({ ...signedIn(), "GET /cart": () => networkError() });
    renderApp("/checkout");
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't load your cart");
    expect(screen.queryByText("Nothing to checkout")).toBeNull();
  });

  it("summarizes the order", async () => {
    mockApi({ ...signedIn(), "GET /cart": () => json(cartOf([rex, 2], [zara, 1])) });
    renderApp("/checkout");
    await screen.findByText("Order Summary");
    expect(screen.getByText("$99.98")).toBeInTheDocument();
    expect(screen.getByText("$189.97")).toBeInTheDocument();
  });

  it("places the order, confirms it, and refreshes the cart and orders", async () => {
    let cart: Cart = cartOf([rex, 2]);
    const placed = order({ id: "order-7", customerEmail: "ada@example.com" });
    const api = mockApi({
      ...signedIn(),
      "GET /cart": () => json(cart),
      "POST /checkout": () => ((cart = { items: [], total: 0 }), json(placed, 201)),
    });
    queryClient.setQueryData(["orders"], { orders: [] });
    renderApp("/checkout");

    await fillAndSubmit();
    expect(await screen.findByText("Order Confirmed!")).toBeInTheDocument();
    expect(screen.getByText(/order-7/)).toBeInTheDocument();
    expect(screen.getByText(/ada@example.com/)).toBeInTheDocument();
    expect(api.callsTo("POST /checkout")[0].body).toEqual({
      name: "Ada Lovelace",
      email: "ada@example.com",
    });

    // Cart badge empties; Orders will refetch.
    await waitFor(() =>
      expect(queryClient.getQueryData(["cart"])).toEqual({ items: [], total: 0 }),
    );
    expect(queryClient.getQueryState(["orders"])?.isInvalidated).toBe(true);
    expect(screen.getByRole("link", { name: "View your orders" })).toHaveAttribute("href", "/orders");
  });

  it("announces a failed order and keeps the form", async () => {
    mockApi({
      ...signedIn(),
      "GET /cart": () => json(cartOf([rex, 1])),
      "POST /checkout": () => fail(400, { formErrors: [], fieldErrors: { name: ["Required"] } }),
    });
    renderApp("/checkout");
    await fillAndSubmit("   ");
    expect(await screen.findByRole("alert")).toHaveTextContent("name: Required");
    expect(screen.getByLabelText("Email")).toHaveValue("ada@example.com");
  });

  it("places only one order for a double-submit", async () => {
    const pending = deferred();
    const api = mockApi({
      ...signedIn(),
      "GET /cart": () => json(cartOf([rex, 1])),
      "POST /checkout": () => pending.promise,
    });
    renderApp("/checkout");
    await userEvent.type(await screen.findByLabelText("Full Name"), "Ada");
    await userEvent.type(screen.getByLabelText("Email"), "ada@example.com");
    const form = screen.getByRole("button", { name: "Place Order" }).closest("form")!;
    fireEvent.submit(form);
    fireEvent.submit(form);
    await waitFor(() => expect(screen.getByRole("button", { name: "Processing..." })).toBeDisabled());
    expect(api.callsTo("POST /checkout")).toHaveLength(1);
    await act(async () => pending.resolve(json(order(), 201)));
  });
});
