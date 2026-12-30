"use client";

import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "../lib/router";
import { AnimatePresence, motion } from "framer-motion";
import { Menu, Moon, Sun, X } from "lucide-react";
import { useTheme } from "../lib/theme";
import LogoMark from "./LogoMark";

const NAV_LINKS = [
  { label: "Features", to: "/#features" },
  { label: "How it works", to: "/#how-it-works" },
  { label: "Templates", to: "/templates" },
  { label: "Saved briefs", to: "/history" },
];

export default function Navbar() {
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
  }, [location.pathname, location.hash]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header className="nav-surface sticky top-0 z-40 border-b border-white/5 backdrop-blur-2xl">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
        {/* brand */}
        <Link
          to="/"
          className="group flex shrink-0 items-center gap-2.5 rounded-lg py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70">
          <LogoMark className="h-7 w-7 shrink-0 transition-transform duration-300 group-hover:scale-105" />
          <span
            style={{ fontFamily: "'Outfit', sans-serif" }}
            className="bg-gradient-to-br from-violet-600 via-indigo-600 to-cyan-500 bg-clip-text text-[22px] font-bold tracking-tight text-transparent">
            Clause
          </span>
        </Link>

        {/* center links */}
        <nav
          className="hidden items-center gap-1 md:flex"
          aria-label="Main navigation">
          {NAV_LINKS.map((l) => (
            <Link
              key={l.label}
              to={l.to}
              className="rounded-lg px-3 py-1.5 text-[13px] font-medium text-white/55 transition hover:bg-white/5 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70">
              {l.label}
            </Link>
          ))}
        </nav>

        {/* right cluster */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            onClick={toggleTheme}
            aria-label={
              theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
            }
            title={theme === "dark" ? "Light mode" : "Dark mode"}
            className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-white/70 transition hover:border-violet-400/40 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70">
            {theme === "dark" ? (
              <Sun className="h-4 w-4 text-amber-300" />
            ) : (
              <Moon className="h-4 w-4 text-violet-600" />
            )}
          </button>

          <button
            onClick={() => navigate("/workspace")}
            className="btn-gradient hidden h-9 items-center gap-1.5 rounded-xl px-4 text-[13px] font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300/70 sm:inline-flex">
            Open Workspace
          </button>

          <button
            className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 text-white/70 transition hover:text-white md:hidden"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}>
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* mobile panel */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.25 }}
            className="nav-surface overflow-hidden border-t border-white/5 backdrop-blur-2xl md:hidden">
            <div className="space-y-1 px-4 py-3">
              {NAV_LINKS.map((l) => (
                <Link
                  key={l.label}
                  to={l.to}
                  className="block rounded-xl px-3 py-2.5 text-sm font-medium text-white/70 transition hover:bg-white/5 hover:text-white">
                  {l.label}
                </Link>
              ))}
              <button
                onClick={() => navigate("/workspace")}
                className="btn-gradient mt-2 flex h-11 w-full items-center justify-center rounded-xl text-sm font-semibold text-white">
                Open Workspace
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}