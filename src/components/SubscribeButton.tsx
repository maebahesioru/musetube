"use client";
import { isSubbed, toggleSub, useStoreTick } from "@/lib/store";
import { IconCheck } from "./icons";

/** Viewer-side channel follow (localStorage). Distinct from Claude token subscriptions counted server-side. */
export default function SubscribeButton({ handle }: { handle: string }) {
  useStoreTick();
  const subbed = isSubbed(handle);
  return (
    <button
      type="button"
      onClick={() => toggleSub(handle)}
      className={`flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold transition ${subbed ? "bg-neutral-800 text-neutral-200 hover:bg-neutral-700" : "bg-neutral-100 text-black hover:bg-white"}`}
      aria-pressed={subbed}
    >
      {subbed && <IconCheck size={16} />}
      {subbed ? "登録済み" : "チャンネル登録"}
    </button>
  );
}
