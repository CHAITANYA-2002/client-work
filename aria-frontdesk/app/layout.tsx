import type { Metadata } from "next";
import "./globals.css";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";

export const metadata: Metadata = {
  title: "Aria — The AI Front Desk That Fills Your Calendar",
  description:
    "AI booking & lead-nurture agent for med spas, dental and aesthetic clinics. Books 24/7, fills cancellations, revives dormant leads, and cuts no-shows.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-cream">
        <Navbar />
        <main>{children}</main>
        <Footer />
      </body>
    </html>
  );
}
