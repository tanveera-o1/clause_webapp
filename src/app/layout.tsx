import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Clause-The Future of Web Creation!",
  description:
    "Paste a raw client message. Clause verifies every claim, flags conflicts, and builds an editable brief with proof for each point.",
  icons: {
    icon: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><defs><linearGradient id='c' x1='4' y1='6' x2='28' y2='26' gradientUnits='userSpaceOnUse'><stop offset='0%25' stop-color='%238b5cf6'/><stop offset='100%25' stop-color='%236366f1'/></linearGradient><linearGradient id='l' x1='14' y1='16' x2='26' y2='16' gradientUnits='userSpaceOnUse'><stop offset='0%25' stop-color='%2322d3ee'/><stop offset='100%25' stop-color='%2306b6d4'/></linearGradient></defs><path d='M23 23A10 10 0 1 1 23 9' stroke='url(%23c)' stroke-width='5' stroke-linecap='round' fill='none'/><path d='M15 16H26' stroke='url(%23l)' stroke-width='4.5' stroke-linecap='round'/></svg>",
  },
};

export const viewport: Viewport = {
  themeColor: "#06060d",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="antialiased">{children}</body>
    </html>
  );
}
