import { describe, expect, it } from "vitest";
import { api, ApiError } from "~/lib/api";
import { fail, json, mockApi, networkError } from "./helpers";

describe("api client", () => {
  it("calls the API on port 3001 of the page's own host", async () => {
    const { fetch } = mockApi({ "GET /personas": () => json([]) });
    await api.get("/personas");
    expect(String(fetch.mock.calls[0][0])).toBe(
      `${location.protocol}//${location.hostname}:3001/personas`,
    );
  });

  it("parses a JSON response", async () => {
    mockApi({ "GET /health": () => json({ status: "ok" }) });
    await expect(api.get("/health")).resolves.toEqual({ status: "ok" });
  });

  it("sends the saved token as a bearer token", async () => {
    localStorage.setItem("auth_token", "abc123");
    const { calls } = mockApi({ "GET /cart": () => json({}) });
    await api.get("/cart");
    expect(calls[0].headers.Authorization).toBe("Bearer abc123");
  });

  it("sends no Authorization header when signed out", async () => {
    const { calls } = mockApi({ "GET /cart": () => json({}) });
    await api.get("/cart");
    expect(calls[0].headers).not.toHaveProperty("Authorization");
  });

  it("sends a JSON body with a JSON content type", async () => {
    const { calls } = mockApi({ "POST /cart": () => json({}) });
    await api.post("/cart", { personaId: "p-001", quantity: 2 });
    expect(calls[0].body).toEqual({ personaId: "p-001", quantity: 2 });
    expect(calls[0].headers["Content-Type"]).toBe("application/json");
  });

  it("sends no content type without a body (Fastify rejects an empty JSON body)", async () => {
    const { calls } = mockApi({ "DELETE /cart/cart-1": () => json({}) });
    await api.delete("/cart/cart-1");
    expect(calls[0].method).toBe("DELETE");
    expect(calls[0].headers).not.toHaveProperty("Content-Type");
  });

  it("throws an ApiError with the status and the server's message", async () => {
    mockApi({ "GET /personas/x": () => fail(404, "Persona not found") });
    const err = await api.get("/personas/x").catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 404, message: "Persona not found" });
  });

  it("flattens validation errors into a readable message", async () => {
    mockApi({
      "POST /auth/register": () =>
        fail(400, {
          formErrors: [],
          fieldErrors: {
            email: ["Invalid email"],
            password: ["Too short", "Too simple"],
          },
        }),
    });
    await expect(api.post("/auth/register", {})).rejects.toThrow(
      "email: Invalid email; password: Too short, Too simple",
    );
  });

  it("falls back to the status when the error body isn't JSON", async () => {
    mockApi({});
    // Override with a non-JSON 502 response.
    globalThis.fetch = async () => new Response("<html>Bad gateway</html>", { status: 502 });
    await expect(api.get("/anything")).rejects.toMatchObject({
      status: 502,
      message: "Request failed: 502",
    });
  });

  it("lets network failures through as-is (not as ApiError)", async () => {
    mockApi({ "GET /personas": () => networkError() });
    const err = await api.get<never>("/personas").catch((e: Error) => e);
    expect(err).not.toBeInstanceOf(ApiError);
    expect(err.message).toBe("Failed to fetch");
  });
});
