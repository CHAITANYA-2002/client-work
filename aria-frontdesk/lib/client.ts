"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function call<T = unknown>(path: string, body: unknown = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    throw new ApiError(0, "Can't reach the server. Check the connection and try again.");
  }
  const json = (await res.json().catch(() => null)) as { success: boolean; data?: T; error?: string } | null;
  if (!res.ok || !json?.success) throw new ApiError(res.status, json?.error ?? "Something went wrong. Please try again.");
  return json.data as T;
}

export const desk = <T = unknown>(op: string, body: unknown = {}) => call<T>(`/api/desk/${op}`, body);

/** Poll while the tab is visible. Keeps the last good data on a failed poll. */
export function usePoll<T>(load: () => Promise<T>, everyMs: number, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fn = useRef(load);
  fn.current = load;
  const seq = useRef(0);
  const flying = useRef(false);

  const refresh = useCallback(async () => {
    const mine = ++seq.current;
    flying.current = true;
    try {
      const d = await fn.current();
      if (mine !== seq.current) return;
      setData(d);
      setError(null);
    } catch (e) {
      if (mine !== seq.current) return;
      setError(e instanceof Error ? e.message : "Could not load.");
      if (e instanceof ApiError && e.status === 401 && location.pathname.startsWith("/desk")) location.href = "/login";
    } finally {
      if (mine === seq.current) flying.current = false;
    }
  }, []);

  useEffect(() => {
    setData(null);
    setError(null);
    void refresh();
    const t = setInterval(() => {
      // a slow answer is waited for, not thrown away
      if (document.visibilityState === "visible" && !flying.current) void refresh();
    }, everyMs);
    return () => {
      clearInterval(t);
      seq.current++;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [everyMs, refresh, ...deps]);

  return { data, error, refresh, setData };
}

export function ago(at: number, now: number): string {
  const m = Math.max(0, Math.round((now - at) / 60_000));
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  if (m < 1440) return `${Math.round(m / 60)} h ago`;
  return `${Math.round(m / 1440)} d ago`;
}

export function hexToRgb(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
}

export function brandStyle(hex: string): React.CSSProperties {
  return { "--brand": hexToRgb(hex) } as React.CSSProperties;
}

/** Stable anonymous id for a website visitor. */
export function visitorId(key: string): string {
  try {
    const had = localStorage.getItem(key);
    if (had && /^[A-Za-z0-9_-]{16,64}$/.test(had)) return had;
    const fresh = newVisitor();
    localStorage.setItem(key, fresh);
    return fresh;
  } catch {
    return newVisitor();
  }
}

export function newVisitor(): string {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}
