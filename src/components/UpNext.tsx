"use client";
import { useState } from "react";
import VideoCard, { type VideoCardData } from "./VideoCard";
import { IconBolt } from "./icons";

type Props = {
  all: VideoCardData[];
  related: VideoCardData[];
  fromChannel: VideoCardData[];
  channelName: string;
  shorts: VideoCardData[];
};

type ChipKey = "all" | "related" | "channel";

/** Watch-page right rail with YouTube-style filter chips. */
export default function UpNext({ all, related, fromChannel, channelName, shorts }: Props) {
  const [chip, setChip] = useState<ChipKey>("all");
  const chips: { key: ChipKey; label: string }[] = [
    { key: "all", label: "すべて" },
    { key: "related", label: "関連動画" },
    { key: "channel", label: `${channelName} から` },
  ];
  const list = chip === "all" ? all : chip === "related" ? related : fromChannel;
  return (
    <aside>
      <div className="mb-3 flex flex-wrap gap-2" role="tablist" aria-label="関連動画フィルター">
        {chips.map((c) => (
          <button
            key={c.key} type="button" role="tab" aria-selected={chip === c.key}
            onClick={() => setChip(c.key)}
            data-testid={`upnext-chip-${c.key}`}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${chip === c.key ? "bg-neutral-100 text-black" : "bg-neutral-800 text-neutral-200 hover:bg-neutral-700"}`}
          >
            {c.label}
          </button>
        ))}
      </div>
      <div className="space-y-3" data-testid="upnext-list">
        {list.map((x) => <VideoCard key={x.id} v={x} layout="row" />)}
        {list.length === 0 && <p className="text-sm text-neutral-500">表示できる動画がありません。</p>}
      </div>
      {shorts.length > 0 && (
        <>
          <h2 className="mb-3 mt-6 flex items-center gap-2 font-bold"><span className="text-rose-500"><IconBolt size={19} /></span> Shorts</h2>
          <div className="grid grid-cols-3 gap-2">
            {shorts.map((x) => <VideoCard key={x.id} v={x} />)}
          </div>
        </>
      )}
    </aside>
  );
}
