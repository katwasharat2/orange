"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

const destinations = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/dashboard/templates", label: "Templates" },
];

export function DashboardNavigation() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Workspace"
      className="flex flex-wrap gap-1 md:flex-col md:border-r md:border-border md:pr-5"
    >
      {destinations.map(({ href, label }) => (
        <Link
          key={href}
          href={href}
          aria-current={pathname === href ? "page" : undefined}
          onNavigate={(event) => {
            if (pathname === "/dashboard" && href !== pathname) {
              // A full navigation lets the workspace's beforeunload guard protect its draft.
              event.preventDefault();
              window.location.assign(href);
            }
          }}
          className={cn(
            "inline-flex min-h-11 items-center rounded-md px-3 text-sm font-semibold outline-none hover:bg-card focus-visible:ring-2 focus-visible:ring-ring",
            pathname === href && "bg-accent text-primary hover:bg-accent",
          )}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
