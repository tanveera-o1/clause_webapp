"use client";

/**
 * Tiny react-router compatible shim backed by the Next.js App Router.
 * Keeps the original component code (`<Link to>`, `useNavigate`, `useLocation`)
 * working without rewriting the whole UI.
 */
import NextLink from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";

interface LinkProps {
  to: string;
  children: ReactNode;
  className?: string;
  onClick?: () => void;
  "aria-label"?: string;
  style?: React.CSSProperties;
  title?: string;
}

export function Link({ to, children, ...rest }: LinkProps) {
  return (
    <NextLink href={to || "/"} prefetch={false} {...rest}>
      {children}
    </NextLink>
  );
}

export function useNavigate() {
  const router = useRouter();
  return useCallback(
    (to: string) => {
      if (!to) return;
      if (to.startsWith("#")) {
        const el = document.getElementById(to.slice(1));
        el?.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
      router.push(to);
    },
    [router],
  );
}

export interface Loc {
  pathname: string;
  hash: string;
  search: string;
}

export function useLocation(): Loc {
  const pathname = usePathname() || "/";
  const [hash, setHash] = useState("");

  useEffect(() => {
    const sync = () => setHash(window.location.hash || "");
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, [pathname]);

  return { pathname, hash, search: "" };
}
