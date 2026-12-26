"use client";
import { seekPlayerTo } from "@/lib/playerBus";

const TS_RE = /(^|\s)(\d{1,2}):(\d{2})(?::(\d{2}))?(?=\s|$|[。、）)])/g;
const URL_RE = /(https?:\/\/[^\s<]+)/g;

export function hasTimestamp(text: string): boolean {
  TS_RE.lastIndex = 0;
  return TS_RE.test(text);
}

/** Render text with clickable timestamps (seek) and URLs (links). */
export function RichText({ text }: { text: string }) {
  const lines = text.split("\n");
  return (
    <>
      {lines.map((line, li) => (
        <span key={li}>
          {li > 0 && <br />}
          {line.split(URL_RE).map((part, pi) => {
            if (/^https?:\/\//.test(part)) {
              return (
                <a key={pi} href={part} target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline">
                  {part}
                </a>
              );
            }
            const nodes: React.ReactNode[] = [];
            let last = 0;
            let m: RegExpExecArray | null;
            TS_RE.lastIndex = 0;
            let ki = 0;
            while ((m = TS_RE.exec(part)) !== null) {
              const start = m.index + m[1].length;
              const label = m[3] !== undefined ? `${m[2]}:${m[4]}` : `${m[2]}:${m[3]}`;
              // m groups: [full, prefix, a, b, c?] — for h:mm:ss, a=h, b=mm, c=ss
              const seconds = m[4] !== undefined
                ? Number(m[2]) * 3600 + Number(m[3]) * 60 + Number(m[4])
                : Number(m[2]) * 60 + Number(m[3]);
              const labelText = m[4] !== undefined ? `${m[2]}:${m[3]}:${m[4]}` : `${m[2]}:${m[3]}`;
              void label;
              if (start > last) nodes.push(part.slice(last, start));
              nodes.push(
                <button
                  key={ki++} type="button"
                  onClick={() => seekPlayerTo(seconds)}
                  className="font-medium text-blue-400 hover:underline"
                  data-testid="timestamp-link"
                >
                  {labelText}
                </button>
              );
              last = start + labelText.length;
            }
            if (last < part.length) nodes.push(part.slice(last));
            return <span key={pi}>{nodes}</span>;
          })}
        </span>
      ))}
    </>
  );
}
