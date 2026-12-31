const BASE = `${process.env.EXPO_PUBLIC_BACKEND_URL}/api`;

export const API_V2_URL = `${BASE}/v2`;

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

let authToken: string | null = null;
let unauthorizedHandler: ((message: string) => void) | null = null;

export function setAuthToken(token: string | null) {
  authToken = token;
}

export function onUnauthorized(handler: (message: string) => void) {
  unauthorizedHandler = handler;
}

function readDetail(payload: any, status: number): string {
  const d = payload?.detail ?? payload?.error;
  if (typeof d === "string") return d;
  if (Array.isArray(d)) return "Please check the highlighted fields and try again.";
  if (status >= 500) return "Something went wrong on our side. Please try again.";
  return "Request failed. Please try again.";
}

export async function api<T = any>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  const sentToken = authToken;
  if (sentToken) headers.Authorization = `Bearer ${sentToken}`;
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      method: options.method ?? "GET",
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiError(0, "You appear to be offline. Check your connection and try again.");
  }
  let payload: any = null;
  try {
    payload = await res.json();
  } catch {
    payload = null;
  }
  if (!res.ok) {
    const message = readDetail(payload, res.status);
    // Only a token we actually sent (and that is still current) can have expired.
    if (res.status === 401 && sentToken && sentToken === authToken && unauthorizedHandler) unauthorizedHandler(message);
    throw new ApiError(res.status, message);
  }
  return payload as T;
}
