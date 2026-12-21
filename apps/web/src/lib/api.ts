// Set VITE_API_URL to point at a deployed API. Without it, assume the API runs
// on port 3001 of whatever host served this page, so the app works the same
// whether it's opened via localhost, 127.0.0.1 or a LAN address.
const API_BASE = (
  import.meta.env.VITE_API_URL ??
  `${window.location.protocol}//${window.location.hostname}:3001`
).replace(/\/+$/, "");

class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

function getToken(): string | null {
  return localStorage.getItem("auth_token");
}

// The API sends `error` either as a string or, for validation failures,
// as Zod's flattened shape: { formErrors: string[], fieldErrors: { [field]: string[] } }.
function errorMessage(body: unknown, status: number): string {
  const error = (body as { error?: unknown })?.error;
  if (typeof error === "string") return error;
  if (error && typeof error === "object") {
    const { formErrors = [], fieldErrors = {} } = error as {
      formErrors?: string[];
      fieldErrors?: Record<string, string[] | undefined>;
    };
    const messages = [
      ...formErrors,
      ...Object.entries(fieldErrors).map(
        ([field, errs]) => `${field}: ${(errs ?? []).join(", ")}`,
      ),
    ];
    if (messages.length > 0) return messages.join("; ");
  }
  return `Request failed: ${status}`;
}

async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const token = getToken();
  // Only declare a JSON body when there is one: Fastify rejects
  // `Content-Type: application/json` with an empty body (e.g. DELETE) as a 400.
  const headers: Record<string, string> = {
    ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
    ...((options.headers as Record<string, string>) ?? {}),
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new ApiError(response.status, errorMessage(body, response.status));
  }

  return response.json() as Promise<T>;
}

export const api = {
  get: <T>(path: string) => request<T>(path),

  post: <T>(path: string, body?: unknown) =>
    request<T>(path, {
      method: "POST",
      body: body ? JSON.stringify(body) : undefined,
    }),

  put: <T>(path: string, body?: unknown) =>
    request<T>(path, {
      method: "PUT",
      body: body ? JSON.stringify(body) : undefined,
    }),

  delete: <T>(path: string) => request<T>(path, { method: "DELETE" }),
};

export { ApiError };
