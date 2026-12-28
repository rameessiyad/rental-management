import { AUTH_COOKIES } from "@rental/shared";
import { NextResponse, type NextRequest } from "next/server";

const PROTECTED = [
  "/dashboard",
  "/equipment",
  "/categories",
  "/stock",
  "/maintenance",
  "/rentals",
  "/bookings",
  "/calendar",
  "/quotations",
  "/rental-orders",
  "/dispatches",
  "/returns",
  "/damage",
  "/customers",
  "/reports",
  "/branches",
  "/settings",
  "/onboarding",
];
const GUEST_ONLY = ["/login", "/register", "/forgot-password"];

const within = (pathname: string, routes: string[]) =>
  routes.some((route) => pathname === route || pathname.startsWith(`${route}/`));

/**
 * A fast redirect based on whether this browser has a session at all. It is a convenience,
 * not the security boundary: the API verifies every request.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const hasSession = request.cookies.has(AUTH_COOKIES.marker);

  if (!hasSession && within(pathname, PROTECTED)) {
    const login = new URL("/login", request.url);
    login.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(login);
  }
  if (hasSession && within(pathname, GUEST_ONLY)) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }
  return NextResponse.next();
}

export const config = { matcher: ["/((?!api|_next|.*\\..*).*)"] };
