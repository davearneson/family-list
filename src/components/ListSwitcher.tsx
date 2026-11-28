"use client";

import { useRouter } from "next/navigation";

export type SwitcherGroup = { name: string; people: { id: number; label: string }[] };

/**
 * "See another list": the phone's own picker, so going from one list to the next is one tap.
 * Looks like a button; the real <select> sits invisibly on top of it.
 */
export function ListSwitcher({ currentId, groups }: { currentId: number; groups: SwitcherGroup[] }) {
  const router = useRouter();
  return (
    <div className="relative inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-zinc-300 bg-white px-4 text-[15px] font-medium text-zinc-900 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-zinc-900 hover:bg-zinc-50 sm:w-auto">
      <span aria-hidden>See another list</span>
      <svg viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4 text-zinc-500" aria-hidden>
        <path d="M5.2 7.2a.75.75 0 0 1 1.06 0L10 10.94l3.74-3.74a.75.75 0 1 1 1.06 1.06l-4.27 4.27a.75.75 0 0 1-1.06 0L5.2 8.26a.75.75 0 0 1 0-1.06Z" />
      </svg>
      <select
        aria-label="See another list"
        value={currentId}
        onChange={(e) => {
          const id = Number(e.target.value);
          router.push(id === 0 ? "/" : `/list/${id}`);
        }}
        className="absolute inset-0 h-full w-full cursor-pointer appearance-none opacity-0"
      >
        <option value={0}>Everyone&rsquo;s lists</option>
        {groups.map((g) => (
          <optgroup key={g.name} label={g.name}>
            {g.people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </div>
  );
}
