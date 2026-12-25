import type { Metadata, Viewport } from "next";
import React from "react";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://dyslexicdragon.com"),
  title: "Mission Control 5S",
  description:
    "Standalone 8-deck 3D starship command interface for orchestrating your AI agent fleet — built by Dyslexic Dragon.",
  icons: {
    icon: "/favicon.ico",
    apple: "/brand/mc5s-emblem-512.png",
  },
  openGraph: {
    title: "Mission Control 5S",
    description:
      "Free, open-source 8-deck 3D command deck for AI agent fleets.",
    images: [{ url: "/brand/mc5s-og-hero-1200x630.png", width: 1200, height: 630 }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Mission Control 5S",
    description:
      "Free, open-source 8-deck 3D command deck for AI agent fleets.",
    images: ["/brand/mc5s-og-hero-1200x630.png"],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#050811",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen w-full overflow-x-hidden bg-slate-950 text-slate-100">
        {children}
      </body>
    </html>
  );
}
