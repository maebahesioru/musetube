"use client";
import { isNotifyOn, isSubbed, setNotifyOn, toggleSub, useStoreTick } from "@/lib/store";
import { IconBell, IconBellOff, IconCheck } from "./icons";

/** Viewer-side channel follow (localStorage). Distinct from Claude token subscriptions counted server-side. */
export default function SubscribeButton({ handle }: { handle: string }) {
  useStoreTick();
  const subbed = isSubbed(handle);
  const notifyOn = isNotifyOn(handle);
  return (
    <span className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={() => toggleSub(handle)}
        className={`flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold transition ${subbed ? "bg-neutral-800 text-neutral-200 hover:bg-neutral-700" : "bg-neutral-100 text-black hover:bg-white"}`}
        aria-pressed={subbed}
      >
        {subbed && <IconCheck size={16} />}
        {subbed ? "登録済み" : "チャンネル登録"}
      </button>
      {subbed && (
        <button
          type="button"
          onClick={() => setNotifyOn(handle, !notifyOn)}
          aria-pressed={notifyOn}
          title={notifyOn ? "通知オン（クリックでオフ）" : "通知オフ（クリックでオン）"}
          className={`flex h-9 w-9 items-center justify-center rounded-full transition ${notifyOn ? "bg-neutral-800 text-white hover:bg-neutral-700" : "bg-neutral-800/60 text-neutral-500 hover:bg-neutral-700"}`}
        >
          {notifyOn ? <IconBell size={19} /> : <IconBellOff size={19} />}
        </button>
      )}
    </span>
  );
}
