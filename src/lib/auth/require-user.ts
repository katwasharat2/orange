import "server-only";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

import { getAuth } from "@/lib/auth/auth";

export async function getSessionUser(requestHeaders: Headers) {
  // Server components cannot write the refreshed session cookie.
  const session = await getAuth().api.getSession({
    headers: requestHeaders,
    query: { disableRefresh: true },
  });
  return session?.user ?? null;
}

export const getCurrentUser = cache(async () =>
  getSessionUser(await headers()),
);

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/sign-in");
  }
  return user;
}
