import type { Metadata } from "next";
import { ManageBooking } from "@/components/site/ManageBooking";
import { viewByToken } from "@/lib/server/manage";
import { HttpError } from "@/lib/server/rpc";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your booking" };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  try {
    return <ManageBooking token={token} start={await viewByToken(token)} />;
  } catch (e) {
    if (!(e instanceof HttpError)) throw e;
    return (
      <main className="wrap py-24 text-center">
        <h1 className="font-display text-3xl font-medium">This link no longer works</h1>
        <p className="mt-2 text-pencil">The booking may have been removed. Please contact the clinic.</p>
      </main>
    );
  }
}
