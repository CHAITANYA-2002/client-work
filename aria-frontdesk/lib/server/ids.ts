import { randomBytes } from "node:crypto";

const SAFE = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"; // no 0/O, 1/I/L

function pick(n: number, alphabet: string): string {
  return Array.from(randomBytes(n), (b) => alphabet[b % alphabet.length]).join("");
}

export const newId = (prefix: string) => `${prefix}_${randomBytes(8).toString("hex")}`;
export const newToken = () => randomBytes(18).toString("base64url");

/** Booking code such as LUM-4K2P7Q, easy to read over the phone. */
export function newCode(clinicName: string): string {
  const letters = clinicName
    .normalize("NFD")
    .replace(/[^a-zA-Z]/g, "")
    .toUpperCase()
    .padEnd(3, "X")
    .slice(0, 3);
  return `${letters}-${pick(6, SAFE)}`;
}
