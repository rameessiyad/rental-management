"use client";

import Link from "next/link";
import { authLinkClass } from "@/components/auth/auth-frame";
import { logout, useSession } from "@/components/auth/session-provider";

export function SignOutLink() {
  const { user, tenant } = useSession();

  return (
    <p className="text-muted-foreground mt-6 text-center text-sm">
      Signed in as {user.email}.{" "}
      {tenant && (
        <>
          <Link href="/dashboard" className={authLinkClass}>
            Back to {tenant.name}
          </Link>
          {" · "}
        </>
      )}
      <button
        type="button"
        className={`${authLinkClass} cursor-pointer`}
        onClick={() => void logout()}
      >
        Sign out
      </button>
    </p>
  );
}
