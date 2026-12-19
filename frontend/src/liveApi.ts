import { useEffect, useState } from "react";
const root = "/api/live";
export async function api<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(root + path, {
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
    ...(body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Pila": "1" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  if (response.status === 401 && path !== "/login") {
    if (path === "/me") return null as T;
    location.reload();
  }
  const value = await response.json();
  if (!response.ok) throw Error(value.error || "Please try again.");
  return value;
}
export function useRead<T>(
  path: string,
  version: number,
  poll = false,
): { value?: T; error?: string } {
  const [result, set] = useState<{ key: string; value?: T; error?: string }>();
  const key = path + ":" + version;
  useEffect(() => {
    let active = true;
    let timer: number;
    async function read() {
      try {
        const value = await api<T>(path);
        if (active) set({ key, value });
      } catch {
        if (active) set({ key, error: "Could not refresh. Try again." });
      }
      if (active && poll) timer = window.setTimeout(read, 3000);
    }
    if (path) void read();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [key, path, poll]);
  return result?.key === key ? result : {};
}
export type Action = (path: string, body: unknown) => Promise<boolean>;
