import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/Logo";
import { Nav } from "@/components/Nav";
import { getSession } from "@/lib/session";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const { viewer } = await getSession();
  // Pages redirect to the login screen themselves (so they can remember where you were going).
  if (!viewer) return <>{children}</>;

  return (
    <>
      <header className="sticky top-0 z-20 border-b border-zinc-200 bg-[#fafaf9]/90 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between px-4">
          <Link href="/" className="flex shrink-0 items-center gap-2 text-[17px] font-semibold tracking-tight">
            <Logo className="h-6 w-6" />
            Family List
          </Link>
          {/* Not a "Switch" button: people tapped it looking for other lists. It goes to a check page first. */}
          <p className="min-w-0 pl-3 text-right text-[13px] leading-snug text-zinc-500">
            You are logged in as <span className="font-medium text-zinc-900">{viewer.name}</span> —{" "}
            <Link
              href="/switch"
              className="font-medium whitespace-nowrap text-zinc-700 underline underline-offset-2 hover:text-zinc-900"
            >
              not you?
            </Link>
          </p>
        </div>
        <Nav isAdmin={!!viewer.is_admin} />
      </header>
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 pt-6">{children}</main>
    </>
  );
}
