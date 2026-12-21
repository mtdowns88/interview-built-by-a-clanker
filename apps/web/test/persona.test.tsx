import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { queryClient } from "~/lib/queryClient";
import {
  cartOf,
  deferred,
  fail,
  json,
  locationOf,
  mockApi,
  networkError,
  renderApp,
  rex,
  signedIn,
  zara,
} from "./helpers";

const heart = () => screen.getByRole("button", { name: /favorites/ });

describe("Persona page", () => {
  it("shows the persona's details", async () => {
    mockApi({ "GET /personas/p-001": () => json(rex) });
    renderApp("/personas/p-001");
    expect(await screen.findByRole("heading", { name: "Refactor Rex" })).toBeInTheDocument();
    expect(screen.getByText("$49.99")).toBeInTheDocument();
    expect(screen.getByText("(120 reviews)")).toBeInTheDocument();
    for (const cap of rex.capabilities) expect(screen.getByText(cap)).toBeInTheDocument();
  });

  it("says 'not found' for a 404", async () => {
    const api = mockApi({ "GET /personas/p-999": () => fail(404, "Persona not found") });
    renderApp("/personas/p-999");
    expect(await screen.findByText("Persona not found")).toBeInTheDocument();
    expect(api.calls).toHaveLength(1); // a 404 isn't retried
  });

  it("shows a load error, not 'not found', when the request fails", async () => {
    let attempt = 0;
    mockApi({ "GET /personas/p-001": () => (++attempt <= 2 ? networkError() : json(rex)) });
    renderApp("/personas/p-001");

    // The page retries once before giving up.
    const alert = await screen.findByRole("alert", {}, { timeout: 3000 });
    expect(alert).toHaveTextContent("Couldn't load this persona");
    expect(screen.queryByText("Persona not found")).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "Refactor Rex" })).toBeInTheDocument();
  });

  it("asks a signed-out visitor to sign in instead of showing actions", async () => {
    mockApi({ "GET /personas/p-001": () => json(rex) });
    renderApp("/personas/p-001");
    await screen.findByRole("heading", { name: "Refactor Rex" });
    expect(screen.getByText(/to add to cart or save as favorite/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add to Cart" })).toBeNull();
  });

  it("adds to the cart and goes to the cart, already up to date", async () => {
    const cart = cartOf([rex, 1]);
    const api = mockApi({
      ...signedIn(),
      "GET /personas/p-001": () => json(rex),
      "GET /favorites": () => json({ favorites: [] }),
      "POST /cart": () => json(cart),
      "GET /cart": () => json(cart),
    });
    const { router } = renderApp("/personas/p-001");

    const addButton = await screen.findByRole("button", { name: "Add to Cart" });
    // The navbar badge has already loaded the cart once.
    await waitFor(() => expect(api.callsTo("GET /cart")).toHaveLength(1));
    await userEvent.click(addButton);
    await waitFor(() => expect(locationOf(router).pathname).toBe("/cart"));
    expect(api.callsTo("POST /cart")[0].body).toEqual({ personaId: "p-001", quantity: 1 });
    expect(await screen.findByRole("heading", { name: "Your Cart" })).toBeInTheDocument();
    // The cart page used the response; it didn't need to fetch again.
    expect(api.callsTo("GET /cart")).toHaveLength(1);
  });

  it("stays on the page and explains when adding to the cart fails", async () => {
    const api = mockApi({
      ...signedIn(),
      "GET /personas/p-001": () => json(rex),
      "GET /favorites": () => json({ favorites: [] }),
      "POST /cart": () => fail(400, "You can have at most 99 of one persona in your cart"),
    });
    const { router } = renderApp("/personas/p-001");

    await userEvent.click(await screen.findByRole("button", { name: "Add to Cart" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't add to cart: You can have at most 99",
    );
    expect(locationOf(router).pathname).toBe("/personas/p-001");
    expect(api.callsTo("POST /cart")).toHaveLength(1);
  });

  it("shows 'Adding...' and blocks a second click while adding", async () => {
    const pending = deferred();
    const api = mockApi({
      ...signedIn(),
      "GET /personas/p-001": () => json(rex),
      "GET /favorites": () => json({ favorites: [] }),
      "POST /cart": () => pending.promise,
      "GET /cart": () => json(cartOf([rex, 1])),
    });
    renderApp("/personas/p-001");
    await userEvent.click(await screen.findByRole("button", { name: "Add to Cart" }));
    const button = screen.getByRole("button", { name: "Adding..." });
    expect(button).toBeDisabled();
    await userEvent.click(button);
    expect(api.callsTo("POST /cart")).toHaveLength(1);
    await act(async () => pending.resolve(json(cartOf([rex, 1]))));
  });

  it("saves a favorite, then removes it", async () => {
    let favorites = [zara];
    const api = mockApi({
      ...signedIn(),
      "GET /personas/p-001": () => json(rex),
      "GET /favorites": () => json({ favorites }),
      "POST /favorites": () => ((favorites = [zara, rex]), json({ success: true })),
      "DELETE /favorites/p-001": () => ((favorites = [zara]), json({ success: true })),
    });
    renderApp("/personas/p-001");
    await screen.findByRole("heading", { name: "Refactor Rex" });

    await waitFor(() => expect(heart()).toHaveAccessibleName("Save to favorites"));
    expect(heart()).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(heart());
    await waitFor(() => expect(heart()).toHaveAccessibleName("Remove from favorites"));
    expect(heart()).toHaveAttribute("aria-pressed", "true");
    expect(api.callsTo("POST /favorites")[0].body).toEqual({ personaId: "p-001" });

    await userEvent.click(heart());
    await waitFor(() => expect(heart()).toHaveAccessibleName("Save to favorites"));
    expect(api.callsTo("DELETE /favorites/p-001")).toHaveLength(1);
    // The Favorites page's cache was refreshed too.
    expect(queryClient.getQueryData(["favorites"])).toEqual({ favorites: [zara] });
  });

  it("explains when saving a favorite fails", async () => {
    mockApi({
      ...signedIn(),
      "GET /personas/p-001": () => json(rex),
      "GET /favorites": () => json({ favorites: [] }),
      "POST /favorites": () => fail(503, "Service unavailable"),
    });
    renderApp("/personas/p-001");
    await screen.findByRole("heading", { name: "Refactor Rex" });
    await waitFor(() => expect(heart()).toBeEnabled());
    await userEvent.click(heart());
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't save favorite: Service unavailable",
    );
  });
});
