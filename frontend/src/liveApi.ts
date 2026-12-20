import { useEffect, useState } from "react";
const root = "/api/live";
export async function api<T>(
  path: string,
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch(root + path, {
    cache: "no-store",
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(12000)])
      : AbortSignal.timeout(12000),
    ...(body
      ? {
          method: path.startsWith("/profile") ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json", "X-Pila": "1" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  if (
    response.status === 401 &&
    path !== "/login" &&
    path !== "/profile/password"
  ) {
    if (path === "/me") return null as T;
    location.reload();
  }
  const value = await response.json();
  if (!response.ok) throw Error(value.error || "Please try again.");
  return value;
}
export function useRead<T>(path: string, version: number, poll = false) {
  const [attempt, retry] = useState(0);
  const [result, set] = useState<{ key: string; value?: T; error?: string }>();
  const key = JSON.stringify([path, version, attempt]);
  useEffect(() => {
    let timer: number | undefined;
    let current: AbortController | undefined;
    async function read() {
      clearTimeout(timer);
      current?.abort();
      if (poll && document.hidden) return;
      const request = (current = new AbortController());
      try {
        const value = await api<T>(path, undefined, request.signal);
        if (!request.signal.aborted) set({ key, value });
      } catch {
        if (!request.signal.aborted) set({ key, error: "Could not refresh." });
      }
      if (poll && !request.signal.aborted)
        timer = window.setTimeout(read, 3000);
    }
    if (!path) return;
    void read();
    if (poll) document.addEventListener("visibilitychange", read);
    return () => {
      current?.abort();
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", read);
    };
  }, [key, path, poll]);
  return {
    value: result?.key === key ? result.value : undefined,
    error: result?.key === key ? result.error : undefined,
    retry: () => retry((n) => n + 1),
  };
}
export type Action = (path: string, body: unknown) => Promise<boolean>;
