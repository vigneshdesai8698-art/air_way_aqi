import type { Metadata } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { AirAwareProvider } from "@/context/AirAwareContext";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
});

const jetbrains = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "AirAware AI — Breathe Smarter. Live Healthier.",
  description:
    "Explainable Air Quality Intelligence, AirCast ML Forecasting, CleanAir Finder, and Personal Exposure Guidance.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${jakarta.variable} ${jetbrains.variable} antialiased`}>
      <body className="min-h-screen font-sans">
        <AirAwareProvider>{children}</AirAwareProvider>
      </body>
    </html>
  );
}
