import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import {
  deferred,
  fail,
  json,
  locationOf,
  main,
  mockApi,
  networkError,
  renderApp,
  rex,
  zara,
} from "./helpers";

const cards = () => within(main()).queryAllByRole("link", { name: /Rex|Zara/ });

describe("Browse page", () => {
  it("lists personas from the API", async () => {
    mockApi({ "GET /personas": () => json([rex, zara]) });
    renderApp("/");
    expect(await screen.findByText("Refactor Rex")).toBeInTheDocument();
    expect(screen.getByText("Zero-Day Zara")).toBeInTheDocument();
  });

  it("passes the URL's filters to the API", async () => {
    const api = mockApi({ "GET /personas": () => json([zara]) });
    renderApp("/?q=zara&specialty=Security&tier=Enterprise&minPrice=10&maxPrice=100&sort=price-asc");
    await screen.findByText("Zero-Day Zara");
    const query = new URLSearchParams(api.calls[0].path.split("?")[1]);
    expect(Object.fromEntries(query)).toEqual({
      q: "zara",
      specialty: "Security",
      tier: "Enterprise",
      minPrice: "10",
      maxPrice: "100",
      sort: "price-asc",
    });
  });

  it("keeps a zero price filter", async () => {
    const api = mockApi({ "GET /personas": () => json([]) });
    renderApp("/?maxPrice=0");
    await screen.findByText(/No personas found/);
    expect(api.calls[0].path).toBe("/personas?maxPrice=0");
  });

  it("treats a numeric-looking search as text", async () => {
    const api = mockApi({ "GET /personas": () => json([]) });
    renderApp("/?q=123");
    await screen.findByText(/No personas found/);
    expect(api.calls[0].path).toBe("/personas?q=123");
  });

  it("ignores invalid filter values in the URL instead of showing nothing", async () => {
    // e.g. a hand-edited or outdated link.
    const api = mockApi({ "GET /personas": () => json([rex, zara]) });
    renderApp("/?minPrice=abc&specialty=Cooking&sort=random&tier=Pro");
    await screen.findByText("Refactor Rex");
    expect(api.calls[0].path).toBe("/personas?tier=Pro");
  });

  it("updates the URL and the request when a filter is picked", async () => {
    const api = mockApi({
      "GET /personas": (call) => json(call.path.includes("Security") ? [zara] : [rex, zara]),
    });
    const { router } = renderApp("/");
    await screen.findByText("Refactor Rex");

    await userEvent.click(screen.getByRole("button", { name: "Security" }));
    await waitFor(() => expect(screen.queryByText("Refactor Rex")).toBeNull());
    expect(locationOf(router).search).toEqual({ specialty: "Security" });
    expect(api.calls.at(-1)!.path).toBe("/personas?specialty=Security");
  });

  it("searches after typing pauses", async () => {
    const api = mockApi({ "GET /personas": () => json([rex]) });
    const { router } = renderApp("/");
    await screen.findByText("Refactor Rex");

    await userEvent.type(screen.getByRole("searchbox"), "rex");
    await waitFor(() => expect(locationOf(router).search).toEqual({ q: "rex" }));
    // One request for the page, one for the finished search term.
    await waitFor(() => expect(api.calls.map((c) => c.path)).toEqual(["/personas", "/personas?q=rex"]));
  });

  it("keeps the current results, dimmed, while new ones load", async () => {
    const slow = deferred();
    mockApi({
      "GET /personas": (call) => (call.path.includes("Security") ? slow.promise : json([rex, zara])),
    });
    renderApp("/");
    await screen.findByText("Refactor Rex");

    await userEvent.click(screen.getByRole("button", { name: "Security" }));
    const grid = cards()[0].parentElement!;
    expect(cards()).toHaveLength(2);
    expect(grid).toHaveAttribute("aria-busy", "true");

    await act(async () => slow.resolve(json([zara])));
    await waitFor(() => expect(cards()).toHaveLength(1));
    expect(cards()[0].parentElement).toHaveAttribute("aria-busy", "false");
  });

  it("says when nothing matches, and can clear the filters", async () => {
    mockApi({ "GET /personas": (call) => json(call.path.includes("q=") ? [] : [rex]) });
    const { router } = renderApp("/?q=zzz");
    expect(await screen.findByText(/No personas found/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(await screen.findByText("Refactor Rex")).toBeInTheDocument();
    expect(locationOf(router).search).toEqual({});
  });

  it("shows an error, not 'no results', when loading fails, and retries", async () => {
    let attempt = 0;
    mockApi({ "GET /personas": () => (++attempt === 1 ? networkError() : json([rex])) });
    renderApp("/");

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Couldn't load personas");
    expect(screen.queryByText(/No personas found/)).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Refactor Rex")).toBeInTheDocument();
  });

  it("shows the API's message for a rejected filter", async () => {
    mockApi({
      "GET /personas": () => fail(400, { formErrors: [], fieldErrors: { q: ["Too long"] } }),
    });
    renderApp("/?q=x");
    expect(await screen.findByRole("alert")).toHaveTextContent("q: Too long");
  });
});
