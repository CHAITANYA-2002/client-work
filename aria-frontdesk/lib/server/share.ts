import "server-only";
import { networkInterfaces } from "node:os";
import QRCode from "qrcode";
import { origin } from "./rpc";

/** An address a phone can open: on a laptop that is the Wi-Fi address, not localhost. */
export async function shareBase(): Promise<string> {
  const base = await origin();
  const m = base.match(/^http:\/\/(?:localhost|127\.0\.0\.1)(:\d+)?$/);
  if (!m) return base;
  const lan = Object.values(networkInterfaces())
    .flatMap((list) => list ?? [])
    .find((n) => n.family === "IPv4" && !n.internal && /^(192\.168|10\.|172\.(1[6-9]|2\d|3[01]))/.test(n.address));
  return lan ? `http://${lan.address}${m[1] ?? ""}` : base;
}

export function qrSvg(url: string): Promise<string> {
  return QRCode.toString(url, { type: "svg", margin: 1, color: { dark: "#2D1B28", light: "#ffffff" } });
}
