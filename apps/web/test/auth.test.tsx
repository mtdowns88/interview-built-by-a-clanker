import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { AuthProvider, useAuth } from "~/lib/auth";
import { queryClient } from "~/lib/queryClient";
import { alice, deferred, fail, json, mockApi, networkError } from "./helpers";

function Probe() {
  const { user, isLoading, login, logout } = useAuth();
  return (
    <div>
      <p data-testid="state">
        {isLoading ? "loading" : user ? `user:${user.username}` : "signed-out"}
      </p>
      <button
        onClick={() =>
          login({ token: "fresh-token", user: { ...alice, username: "fresh" } })
        }
      >
        log in
      </button>
      <button onClick={logout}>log out</button>
    </div>
  );
}

const renderAuth = () =>
  render(
    <AuthProvider>
      <Probe />
    </AuthProvider>,
  );
const state = () => screen.getByTestId("state").textContent;

describe("AuthProvider", () => {
  it("is signed out, not loading, with no saved token", () => {
    const { fetch } = mockApi({});
    renderAuth();
    expect(state()).toBe("signed-out");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("restores the user from a saved token", async () => {
    localStorage.setItem("auth_token", "saved");
    const { calls } = mockApi({ "GET /auth/me": () => json(alice) });
    renderAuth();
    expect(state()).toBe("loading");
    await waitFor(() => expect(state()).toBe("user:alice"));
    expect(calls[0].headers.Authorization).toBe("Bearer saved");
  });

  it.each([401, 404])("drops a saved token the API rejects with %s", async (status) => {
    localStorage.setItem("auth_token", "stale");
    mockApi({ "GET /auth/me": () => fail(status, "nope") });
    renderAuth();
    await waitFor(() => expect(state()).toBe("signed-out"));
    expect(localStorage.getItem("auth_token")).toBeNull();
  });

  it("keeps the saved token through a network failure", async () => {
    localStorage.setItem("auth_token", "saved");
    mockApi({ "GET /auth/me": () => networkError() });
    renderAuth();
    await waitFor(() => expect(state()).toBe("signed-out"));
    expect(localStorage.getItem("auth_token")).toBe("saved");
  });

  it("saves the token on login", async () => {
    mockApi({ "GET /auth/me": () => json({ ...alice, username: "fresh" }) });
    renderAuth();
    await userEvent.click(screen.getByText("log in"));
    expect(state()).toBe("user:fresh");
    expect(localStorage.getItem("auth_token")).toBe("fresh-token");
  });

  it("clears the token and every cached query on logout", async () => {
    localStorage.setItem("auth_token", "saved");
    mockApi({ "GET /auth/me": () => json(alice) });
    queryClient.setQueryData(["cart"], { items: [], total: 0 });
    renderAuth();
    await waitFor(() => expect(state()).toBe("user:alice"));

    await userEvent.click(screen.getByText("log out"));
    expect(state()).toBe("signed-out");
    expect(localStorage.getItem("auth_token")).toBeNull();
    expect(queryClient.getQueryData(["cart"])).toBeUndefined();
  });

  it("isn't signed out by a stale token's check that finishes after a new login", async () => {
    // A saved token is being checked (slowly) when the user signs in again.
    localStorage.setItem("auth_token", "stale");
    const staleCheck = deferred();
    mockApi({
      "GET /auth/me": (call) =>
        call.headers.Authorization === "Bearer stale"
          ? staleCheck.promise
          : json({ ...alice, username: "fresh" }),
    });
    renderAuth();
    await userEvent.click(screen.getByText("log in"));
    await waitFor(() => expect(state()).toBe("user:fresh"));

    // The old check now fails: it must not touch the new session.
    await act(async () => staleCheck.resolve(fail(401, "expired")));
    await new Promise((r) => setTimeout(r, 0));
    expect(state()).toBe("user:fresh");
    expect(localStorage.getItem("auth_token")).toBe("fresh-token");
  });

  it("doesn't restore a user whose check finishes after logout", async () => {
    localStorage.setItem("auth_token", "saved");
    const check = deferred();
    mockApi({ "GET /auth/me": () => check.promise });
    renderAuth();
    await userEvent.click(screen.getByText("log out"));

    await act(async () => check.resolve(json(alice)));
    await new Promise((r) => setTimeout(r, 0));
    expect(state()).toBe("signed-out");
  });
});
