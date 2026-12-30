"use client";

import { ThemeProvider } from "@/lib/theme";
import Background from "@/components/Background";
import Navbar from "@/components/Navbar";

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Background />
      <div className="relative flex min-h-dvh flex-col">
        <Navbar />
        <div className="flex min-h-0 flex-1 flex-col">{children}</div>
      </div>
    </>
  );
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <Shell>{children}</Shell>
    </ThemeProvider>
  );
}
