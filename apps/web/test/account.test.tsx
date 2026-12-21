import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import {
  alice,
  cartOf,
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

const nav = () => screen.getByRole("navigation");
const findNav = () => screen.findByRole("navigation");

describe("Sign in", () => {
  it("signs in and goes to Browse", async () => {
    const api = mockApi({
      "POST /auth/login": () => json({ token: "t1", user: alice }),
      "GET /auth/me": () => json(alice),
      "GET /personas": () => json([]),
      "GET /cart": () => json({ items: [], total: 0 }),
    });
    const { router } = renderApp("/login");
    await userEvent.type(await screen.findByLabelText("Email"), "alice@example.com");
    await userEvent.type(screen.getByLabelText("Password"), "secret1");
    await userEvent.click(screen.getByRole("button", { name: "Sign In" }));

    await waitFor(() => expect(locationOf(router).pathname).toBe("/"));
    expect(localStorage.getItem("auth_token")).toBe("t1");
    expect(api.callsTo("POST /auth/login")[0].body).toEqual({
      email: "alice@example.com",
      password: "secret1",
    });
    expect(await within(nav()).findByText("alice")).toBeInTheDocument();
  });

  it("announces a wrong password and stays put", async () => {
    mockApi({ "POST /auth/login": () => fail(401, "Invalid email or password") });
    const { router } = renderApp("/login");
    await userEvent.type(await screen.findByLabelText("Email"), "alice@example.com");
    await userEvent.type(screen.getByLabelText("Password"), "wrong");
    await userEvent.click(screen.getByRole("button", { name: "Sign In" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid email or password");
    expect(locationOf(router).pathname).toBe("/login");
    expect(screen.getByRole("button", { name: "Sign In" })).toBeEnabled();
  });

  it("explains a network failure", async () => {
    mockApi({ "POST /auth/login": () => networkError() });
    renderApp("/login");
    await userEvent.type(await screen.findByLabelText("Email"), "a@b.co");
    await userEvent.type(screen.getByLabelText("Password"), "secret1");
    await userEvent.click(screen.getByRole("button", { name: "Sign In" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong");
  });
});

describe("Sign up", () => {
  it("creates the account, signs in and goes to Browse", async () => {
    const api = mockApi({
      "POST /auth/register": () => json({ token: "t2", user: alice }, 201),
      "GET /auth/me": () => json(alice),
      "GET /personas": () => json([]),
      "GET /cart": () => json({ items: [], total: 0 }),
    });
    const { router } = renderApp("/register");
    await userEvent.type(await screen.findByLabelText("Username"), "alice");
    await userEvent.type(screen.getByLabelText("Email"), "alice@example.com");
    await userEvent.type(screen.getByLabelText("Password"), "secret1");
    await userEvent.click(screen.getByRole("button", { name: "Create Account" }));

    await waitFor(() => expect(locationOf(router).pathname).toBe("/"));
    expect(localStorage.getItem("auth_token")).toBe("t2");
    expect(api.callsTo("POST /auth/register")[0].body).toEqual({
      username: "alice",
      email: "alice@example.com",
      password: "secret1",
    });
  });

  it("announces a taken email", async () => {
    mockApi({ "POST /auth/register": () => fail(409, "Email already registered") });
    renderApp("/register");
    await userEvent.type(await screen.findByLabelText("Username"), "alice");
    await userEvent.type(screen.getByLabelText("Email"), "alice@example.com");
    await userEvent.type(screen.getByLabelText("Password"), "secret1");
    await userEvent.click(screen.getByRole("button", { name: "Create Account" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Email already registered");
  });
});

describe("Navigation bar", () => {
  it("offers sign in and sign up when signed out", async () => {
    mockApi({ "GET /personas": () => json([]) });
    renderApp("/");
    expect(await within(await findNav()).findByRole("link", { name: "Sign in" })).toBeInTheDocument();
    expect(within(nav()).getByRole("link", { name: "Sign up" })).toBeInTheDocument();
    expect(within(nav()).queryByRole("link", { name: "Favorites" })).toBeNull();
  });

  it("shows nothing in the account area while a saved token is checked", async () => {
    mockApi({ "GET /auth/me": () => new Promise(() => {}), "GET /personas": () => json([]) });
    localStorage.setItem("auth_token", "saved");
    renderApp("/");
    await screen.findByText("Discover Agentic Personas");
    expect(within(nav()).queryByRole("link", { name: "Sign in" })).toBeNull();
  });

  it("shows account links and the cart count when signed in", async () => {
    mockApi({
      ...signedIn(),
      "GET /personas": () => json([]),
      "GET /cart": () => json(cartOf([rex, 2], [zara, 1])),
    });
    renderApp("/");
    expect(await within(await findNav()).findByRole("link", { name: "Cart, 3 items" })).toBeInTheDocument();
    // Once in the header row and once in the phone row.
    expect(within(nav()).getAllByRole("link", { name: "Favorites" })).toHaveLength(2);
    expect(within(nav()).getAllByRole("link", { name: "Orders" })).toHaveLength(2);
  });

  it("highlights only the current page's link", async () => {
    mockApi({ ...signedIn(), "GET /cart": () => json(cartOf()), "GET /orders": () => json({ orders: [] }) });
    renderApp("/orders");
    await screen.findByText("You haven't placed any orders yet.");
    const [browse] = within(nav()).getAllByRole("link", { name: "Browse" });
    const [orders] = within(nav()).getAllByRole("link", { name: "Orders" });
    expect(orders).toHaveAttribute("aria-current", "page");
    expect(browse).not.toHaveAttribute("aria-current");
  });

  it("signs out: clears the session and returns to Browse", async () => {
    mockApi({
      ...signedIn(),
      "GET /orders": () => json({ orders: [] }),
      "GET /cart": () => json(cartOf([rex, 1])),
      "GET /personas": () => json([]),
    });
    const { router } = renderApp("/orders");
    await userEvent.click(await within(await findNav()).findByRole("button", { name: "Sign out" }));
    await waitFor(() => expect(locationOf(router).pathname).toBe("/"));
    expect(localStorage.getItem("auth_token")).toBeNull();
    expect(within(nav()).getByRole("link", { name: "Sign in" })).toBeInTheDocument();
    expect(within(nav()).queryByRole("link", { name: /Cart/ })).toBeNull();
  });
});

describe("Orders page", () => {
  it("asks a signed-out visitor to sign in", async () => {
    mockApi({});
    renderApp("/orders");
    expect(await screen.findByText("Sign in to view your orders")).toBeInTheDocument();
  });

  it("lists orders with their lines and totals", async () => {
    mockApi({
      ...signedIn(),
      "GET /cart": () => json(cartOf()),
      "GET /orders": () =>
        json({
          orders: [
            order({ id: "order-2", total: 89.99, items: cartOf([zara, 1]).items }),
            order({ id: "order-1" }),
          ],
        }),
    });
    renderApp("/orders");
    const sections = await screen.findAllByRole("region");
    expect(sections.map((s) => within(s).getByRole("heading").textContent)).toEqual([
      "order-2",
      "order-1",
    ]);
    expect(within(sections[1]).getByRole("link", { name: "Refactor Rex" })).toBeInTheDocument();
    // The order total, and the line total for 2 × $49.99.
    expect(within(sections[1]).getAllByText("$99.98")).toHaveLength(2);
  });

  it("shows an error with retry when orders fail to load", async () => {
    mockApi({ ...signedIn(), "GET /cart": () => json(cartOf()), "GET /orders": () => networkError() });
    renderApp("/orders");
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't load your orders");
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});

describe("Favorites page", () => {
  it("asks a signed-out visitor to sign in", async () => {
    mockApi({});
    renderApp("/favorites");
    expect(await screen.findByText("Sign in to view favorites")).toBeInTheDocument();
  });

  it("lists favorites and removes one", async () => {
    let favorites = [rex, zara];
    mockApi({
      ...signedIn(),
      "GET /cart": () => json(cartOf()),
      "GET /favorites": () => json({ favorites }),
      "DELETE /favorites/p-001": () => ((favorites = [zara]), json({ success: true })),
    });
    renderApp("/favorites");
    await userEvent.click(
      await screen.findByRole("button", { name: "Remove Refactor Rex from favorites" }),
    );
    await waitFor(() => expect(screen.queryByText("Refactor Rex")).toBeNull());
    expect(screen.getByText("Zero-Day Zara")).toBeInTheDocument();
  });

  it("shows the empty state", async () => {
    mockApi({ ...signedIn(), "GET /cart": () => json(cartOf()), "GET /favorites": () => json({ favorites: [] }) });
    renderApp("/favorites");
    expect(await screen.findByText("You haven't favorited any personas yet.")).toBeInTheDocument();
  });

  it("shows an error, not 'no favorites', when loading fails", async () => {
    mockApi({ ...signedIn(), "GET /cart": () => json(cartOf()), "GET /favorites": () => networkError() });
    renderApp("/favorites");
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't load your favorites");
    expect(screen.queryByText(/haven't favorited/)).toBeNull();
  });

  it("explains a failed removal", async () => {
    mockApi({
      ...signedIn(),
      "GET /cart": () => json(cartOf()),
      "GET /favorites": () => json({ favorites: [rex] }),
      "DELETE /favorites/p-001": () => fail(503, "Service unavailable"),
    });
    renderApp("/favorites");
    await userEvent.click(await screen.findByRole("button", { name: /Remove Refactor Rex/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't remove favorite: Service unavailable",
    );
    expect(screen.getByText("Refactor Rex")).toBeInTheDocument();
  });
});

describe("Unknown pages", () => {
  it("shows a not-found page with a way back", async () => {
    mockApi({});
    renderApp("/no-such-page");
    expect(await screen.findByRole("heading", { name: "Page not found" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to browse" })).toHaveAttribute("href", "/");
  });
});
