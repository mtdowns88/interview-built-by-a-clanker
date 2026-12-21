import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRouter,
} from "@tanstack/react-router";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { MAX_CART_QUANTITY } from "@acme/shared";
import { CartItem } from "~/components/CartItem";
import { ActionError, ErrorMessage } from "~/components/ErrorMessage";
import { FilterPanel } from "~/components/FilterPanel";
import { PersonaCard } from "~/components/PersonaCard";
import { SearchBar } from "~/components/SearchBar";
import { StarRating } from "~/components/StarRating";
import { cartOf, persona, rex } from "./helpers";

/** Components with <Link> need a router around them. */
async function renderInRouter(ui: ReactNode) {
  const router = createRouter({
    routeTree: createRootRoute({ component: () => ui }),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  const utils = render(<RouterProvider router={router} />);
  await screen.findByText(/./, { selector: "body *" }).catch(() => {});
  return utils;
}

describe("ErrorMessage", () => {
  it("shows the title, the error and a retry button", async () => {
    const onRetry = vi.fn();
    render(<ErrorMessage title="Couldn't load" error={new Error("Boom")} onRetry={onRetry} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Couldn't load");
    expect(screen.getByRole("alert")).toHaveTextContent("Boom");
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("has no retry button without onRetry", () => {
    render(<ErrorMessage title="Couldn't load" error={null} />);
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("ActionError", () => {
  it("renders nothing without an error", () => {
    const { container } = render(<ActionError action="save" error={null} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("names the action that failed", () => {
    render(<ActionError action="remove item" error={new Error("Service unavailable")} />);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Couldn't remove item: Service unavailable",
    );
  });
});

describe("PersonaCard", () => {
  it("shows the name, tier, tagline, rating count and price in dollars", async () => {
    await renderInRouter(<PersonaCard persona={rex} />);
    expect(screen.getByText("Refactor Rex")).toBeInTheDocument();
    expect(screen.getByText("Pro")).toBeInTheDocument();
    expect(screen.getByText(rex.tagline)).toBeInTheDocument();
    expect(screen.getByText("(120)")).toBeInTheDocument();
    // Was $4999.00 when the price was multiplied by 100.
    expect(screen.getByText("$49.99")).toBeInTheDocument();
  });

  it("links to the persona's page", async () => {
    await renderInRouter(<PersonaCard persona={rex} />);
    expect(screen.getByRole("link")).toHaveAttribute("href", "/personas/p-001");
  });

  it("shows three capabilities and a count of the rest", async () => {
    await renderInRouter(<PersonaCard persona={rex} />);
    expect(screen.getByText("Testing")).toBeInTheDocument();
    expect(screen.queryByText("Docs")).toBeNull();
    expect(screen.getByText("+1 more")).toBeInTheDocument();
  });

  it("shows no count with three or fewer capabilities", async () => {
    await renderInRouter(<PersonaCard persona={persona({ capabilities: ["A", "B"] })} />);
    expect(screen.queryByText(/more$/)).toBeNull();
  });
});

describe("StarRating", () => {
  it("gives each instance its own gradient ids", () => {
    // Duplicate ids made every half-star render with the first one's fill.
    const { container } = render(
      <>
        <StarRating rating={4.5} />
        <StarRating rating={2.5} />
      </>,
    );
    const ids = [...container.querySelectorAll("linearGradient")].map((g) => g.id);
    expect(ids.length).toBeGreaterThan(1);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("CartItem", () => {
  const line = (quantity: number) => cartOf([rex, quantity]).items[0];
  const setup = async (quantity: number, disabled = false) => {
    const onUpdateQuantity = vi.fn();
    const onRemove = vi.fn();
    await renderInRouter(
      <CartItem
        item={line(quantity)}
        onUpdateQuantity={onUpdateQuantity}
        onRemove={onRemove}
        disabled={disabled}
      />,
    );
    return { onUpdateQuantity, onRemove };
  };
  const plus = () => screen.getByRole("button", { name: "Increase quantity" });
  const minus = () => screen.getByRole("button", { name: "Decrease quantity" });

  it("shows the unit price and the line total", async () => {
    await setup(3);
    expect(screen.getByText("$49.99/mo")).toBeInTheDocument();
    expect(screen.getByText("$149.97")).toBeInTheDocument();
  });

  it("asks for one more or one less", async () => {
    const { onUpdateQuantity } = await setup(2);
    await userEvent.click(plus());
    await userEvent.click(minus());
    expect(onUpdateQuantity.mock.calls).toEqual([[3], [1]]);
  });

  it("can't go below 1", async () => {
    await setup(1);
    expect(minus()).toBeDisabled();
    expect(plus()).toBeEnabled();
  });

  it(`can't go above ${MAX_CART_QUANTITY}`, async () => {
    await setup(MAX_CART_QUANTITY);
    expect(plus()).toBeDisabled();
    expect(minus()).toBeEnabled();
  });

  it("removes the line", async () => {
    const { onRemove } = await setup(1);
    await userEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(onRemove).toHaveBeenCalledOnce();
  });

  it("disables every control while disabled", async () => {
    await setup(2, true);
    expect(plus()).toBeDisabled();
    expect(minus()).toBeDisabled();
    expect(screen.getByRole("button", { name: "Remove" })).toBeDisabled();
  });
});

describe("FilterPanel", () => {
  const setup = (props: Partial<Parameters<typeof FilterPanel>[0]> = {}) => {
    const handlers = {
      onSpecialtyChange: vi.fn(),
      onTierChange: vi.fn(),
      onSortChange: vi.fn(),
    };
    render(<FilterPanel {...handlers} {...props} />);
    return handlers;
  };

  it("selects a specialty, and clicking it again clears it", async () => {
    const h = setup();
    await userEvent.click(screen.getByRole("button", { name: "Security" }));
    expect(h.onSpecialtyChange).toHaveBeenLastCalledWith("Security");

    screen.getByRole("button", { name: "Security" });
    const h2 = setup({ specialty: "Design" });
    await userEvent.click(screen.getAllByRole("button", { name: "Design" })[1]);
    expect(h2.onSpecialtyChange).toHaveBeenLastCalledWith(undefined);
  });

  it("selects and clears a tier", async () => {
    const h = setup({ tier: "Pro" });
    await userEvent.click(screen.getByRole("button", { name: "Pro" }));
    expect(h.onTierChange).toHaveBeenLastCalledWith(undefined);
    await userEvent.click(screen.getByRole("button", { name: "Starter" }));
    expect(h.onTierChange).toHaveBeenLastCalledWith("Starter");
  });

  it("marks the selected filters as pressed", () => {
    setup({ specialty: "Data", tier: "Enterprise" });
    expect(screen.getByRole("button", { name: "Data" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Design" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "Enterprise" })).toHaveAttribute("aria-pressed", "true");
  });

  it("changes the sort, and Default clears it", async () => {
    const h = setup({ sort: "price-asc" });
    const select = screen.getByRole("combobox", { name: "Sort By" });
    expect(select).toHaveValue("price-asc");
    await userEvent.selectOptions(select, "Top Rated");
    expect(h.onSortChange).toHaveBeenLastCalledWith("rating-desc");
    await userEvent.selectOptions(select, "Default");
    expect(h.onSortChange).toHaveBeenLastCalledWith(undefined);
  });
});

describe("SearchBar", () => {
  it("reports the search once typing pauses for 300ms", () => {
    vi.useFakeTimers();
    const onChange = vi.fn();
    render(<SearchBar value="" onChange={onChange} />);
    const input = screen.getByRole("searchbox");

    fireEvent.change(input, { target: { value: "re" } });
    act(() => vi.advanceTimersByTime(200));
    fireEvent.change(input, { target: { value: "rex" } });
    act(() => vi.advanceTimersByTime(299));
    expect(onChange).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(onChange).toHaveBeenCalledExactlyOnceWith("rex");
  });

  it("clears immediately with the clear button", async () => {
    const onChange = vi.fn();
    render(<SearchBar value="rex" onChange={onChange} />);
    await userEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(onChange).toHaveBeenCalledWith("");
    expect(screen.getByRole("searchbox")).toHaveValue("");
  });

  it("follows the value when it changes from outside (e.g. Back)", () => {
    const { rerender } = render(<SearchBar value="rex" onChange={vi.fn()} />);
    rerender(<SearchBar value="zara" onChange={vi.fn()} />);
    expect(screen.getByRole("searchbox")).toHaveValue("zara");
  });

  it("has an accessible name", () => {
    render(<SearchBar value="" onChange={vi.fn()} />);
    expect(screen.getByRole("searchbox", { name: "Search personas" })).toBeInTheDocument();
  });
});
