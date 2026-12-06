import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "@/components/Providers";
import { Navbar } from "@/components/Navbar";
import { EmailVerificationBanner } from "@/components/EmailVerificationBanner";
import { Footer } from "@/components/Footer";
import { ToastContainer } from "@/components/ToastContainer";

export const metadata: Metadata = {
  title: "VidPulse — Stream & Share",
  description: "Modern video streaming platform built with .NET 10 Vertical Slices & Next.js",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen flex flex-col bg-zinc-950 text-zinc-100 antialiased">
        <Providers>
          <Navbar />
          <EmailVerificationBanner />
          <main className="flex-1">{children}</main>
          <Footer />
          <ToastContainer />
        </Providers>
      </body>
    </html>
  );
}
