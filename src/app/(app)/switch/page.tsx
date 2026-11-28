import Link from "next/link";
import { switchPerson } from "@/app/actions/auth";
import { button, card } from "@/components/ui";
import { requireViewer } from "@/lib/session";

// The header's "not you?" lands here instead of logging out straight away: people tapped the old
// "Switch" button looking for other lists, picked someone else's name, and became that person.
export default async function SwitchPage() {
  const viewer = await requireViewer("/switch");

  return (
    <div className="mx-auto max-w-md space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">You are logged in as {viewer.name}</h1>
        <p className="mt-1 text-zinc-500">Everything you reserve or buy is saved under your name.</p>
      </div>

      <section className={`${card} p-5`}>
        <h2 className="text-lg font-semibold">Looking for someone&rsquo;s list?</h2>
        <p className="mt-1 text-[15px] text-zinc-600">You can see everyone&rsquo;s lists without changing anything.</p>
        <Link href="/" className={`${button()} mt-4 w-full`}>
          See everyone&rsquo;s lists
        </Link>
      </section>

      <section className={`${card} p-5`}>
        <h2 className="text-lg font-semibold">Not {viewer.name}?</h2>
        <p className="mt-1 text-[15px] text-zinc-600">
          If someone else is using this phone or computer, tap below and pick your own name.
        </p>
        <form action={switchPerson}>
          <button className={`${button("secondary")} mt-4 w-full`}>I&rsquo;m someone else</button>
        </form>
      </section>
    </div>
  );
}
