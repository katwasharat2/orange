import Link from "next/link";
import type { ReactNode } from "react";

import { Brand } from "@/components/layout/Brand";

type DashboardShellProps = {
  email: string;
  accountAction: ReactNode;
  children: ReactNode;
};

export function DashboardShell({
  email,
  accountAction,
  children,
}: DashboardShellProps) {
  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:z-10 focus:m-2 focus:rounded-md focus:bg-card focus:p-3 focus:ring-2 focus:ring-ring"
      >
        Skip to content
      </a>
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-4 sm:px-8">
          <Brand />
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className="text-sm break-all text-muted">{email}</span>
            {accountAction}
          </div>
        </div>
      </header>
      <div className="mx-auto grid max-w-6xl gap-6 px-5 py-6 sm:px-8 md:grid-cols-[11rem_minmax(0,1fr)] md:gap-9 md:py-10">
        <nav
          aria-label="Workspace"
          className="md:border-r md:border-border md:pr-5"
        >
          <Link
            href="/dashboard"
            aria-current="page"
            className="inline-flex min-h-11 items-center rounded-md bg-accent px-3 text-sm font-semibold text-primary outline-none focus-visible:ring-2 focus-visible:ring-ring md:flex"
          >
            Dashboard
          </Link>
        </nav>
        <main id="main-content" tabIndex={-1}>
          {children}
        </main>
      </div>
    </>
  );
}
