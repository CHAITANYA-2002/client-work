import Link from "next/link";

export default function NotFound() {
  return (
    <main className="wrap flex min-h-screen flex-col items-center justify-center text-center">
      <h1 className="font-display text-4xl font-medium">Nothing at this address</h1>
      <p className="mt-2 text-pencil">The clinic may have been removed from the studio.</p>
      <Link href="/studio" className="btn-main mt-6">See all demo clinics</Link>
    </main>
  );
}
