"use client";
/**
 * Client-side transcription + upload.
 *
 * Standing design (owner direction, 2026-12-27): transcription runs on
 * the UPLOADER's device, not on the (low-spec) server. This page runs
 * Whisper in the browser via transformers.js (WASM/WebGPU), builds a
 * WebVTT locally, and uploads the video with the subtitle attached in
 * one request. It is strictly best-effort: on low-spec devices the
 * model may be slow or fail — the "字幕なしでアップロード" path is
 * always available and publication never depends on transcription.
 */
import { useRef, useState } from "react";
import Link from "next/link";
import { getToken, setToken } from "@/lib/authClient";

type Phase = "idle" | "loading-model" | "decoding" | "transcribing" | "ready" | "uploading" | "done" | "error";

const MODELS = [
  { id: "Xenova/whisper-base", label: "base（軽量・低スペック向け、約60MB）" },
  { id: "Xenova/whisper-small", label: "small（高精度、約200MB）" },
] as const;

function fmt(t: number): string {
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${s.toFixed(3).padStart(6, "0")}`;
}

type Chunk = { timestamp: [number, number | null]; text: string };

function chunksToVtt(chunks: Chunk[]): string {
  const lines = ["WEBVTT", ""];
  chunks.forEach((c, i) => {
    const start = c.timestamp[0] || 0;
    const end = Math.max(c.timestamp[1] ?? start + 2, start + 0.5);
    const text = (c.text || "").trim();
    if (!text) return;
    lines.push(String(i + 1), `${fmt(start)} --> ${fmt(end)}`, text, "");
  });
  return lines.join("\n");
}

/** Decode the video's audio track and resample to 16kHz mono Float32. */
async function extractAudio(file: File): Promise<Float32Array> {
  const buf = await file.arrayBuffer();
  const AC: typeof AudioContext = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AC();
  try {
    const decoded = await ctx.decodeAudioData(buf);
    const offline = new OfflineAudioContext(1, Math.ceil(decoded.duration * 16000), 16000);
    const src = offline.createBufferSource();
    src.buffer = decoded;
    src.connect(offline.destination);
    src.start();
    const rendered = await offline.startRendering();
    return rendered.getChannelData(0);
  } finally {
    ctx.close().catch(() => { /* ignore */ });
  }
}

export default function ClientTranscribePage() {
  const [phase, setPhase] = useState<Phase>("idle");
  const [status, setStatus] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [model, setModel] = useState<string>(MODELS[0].id);
  const [vtt, setVtt] = useState<string | null>(null);
  const [tokenInput, setTokenInput] = useState("");
  const [hasToken, setHasToken] = useState<boolean>(() => !!getToken());
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [attachId, setAttachId] = useState("");
  const [attachFile, setAttachFile] = useState<File | null>(null);
  const [attachStatus, setAttachStatus] = useState("");
  const [pasteText, setPasteText] = useState("");
  const [pasteFormat, setPasteFormat] = useState<"txt" | "srt" | "vtt">("txt");
  const [pasteStatus, setPasteStatus] = useState("");
  const [pasteBusy, setPasteBusy] = useState(false);
  const [attachBusy, setAttachBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  // /transcribe?video=<id> from a watch page prefills the attach target.
  if (typeof window !== "undefined" && !attachId) {
    const q = new URLSearchParams(window.location.search).get("video");
    if (q && /^\d+$/.test(q)) setTimeout(() => setAttachId(q), 0);
  }

  const busy = phase === "loading-model" || phase === "decoding" || phase === "transcribing" || phase === "uploading";

  async function runTranscribe() {
    if (!file) return;
    try {
      setVtt(null);
      setPhase("decoding");
      setStatus("音声を抽出しています…");
      const audio = await extractAudio(file);
      if (!audio.length) throw new Error("音声トラックを抽出できませんでした");
      setPhase("loading-model");
      setStatus("Whisperモデルを読み込んでいます（初回はダウンロードが入ります）…");
      // transformers.js is loaded from CDN at runtime so the app bundle
      // stays small and the model runs entirely on this device.
      const cdnUrl = "https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2/dist/transformers.min.js";
      const dynamicImport = Function("u", "return import(u)") as (u: string) => Promise<unknown>;
      const mod = await dynamicImport(cdnUrl) as {
        pipeline: (task: string, model: string, opts: Record<string, unknown>) => Promise<unknown>;
        env: { allowLocalModels: boolean };
      };
      mod.env.allowLocalModels = false;
      const transcriber = await mod.pipeline("automatic-speech-recognition", model, {
        quantized: true,
        progress_callback: (p: { status?: string; progress?: number }) => {
          if (p.status === "progress" && typeof p.progress === "number") setProgress(Math.round(p.progress));
        },
      }) as (audio: Float32Array, opts: Record<string, unknown>) => Promise<{ chunks?: Chunk[]; text?: string }>;
      setProgress(null);
      setPhase("transcribing");
      setStatus("文字起こし中です（端末の性能によっては時間がかかります）…");
      const out = await transcriber(audio, {
        chunk_length_s: 30, stride_length_s: 5,
        language: "japanese", task: "transcribe", return_timestamps: true,
      });
      const chunks = out.chunks && out.chunks.length
        ? out.chunks
        : [{ timestamp: [0, null] as [number, null], text: out.text || "" }];
      const text = chunksToVtt(chunks);
      if (!text.replace("WEBVTT", "").trim()) {
        setPhase("error");
        setStatus("発話を検出できませんでした。字幕なしでアップロードできます。");
        return;
      }
      setVtt(text);
      setPhase("ready");
      setStatus(`字幕を生成しました（${chunks.length} キュー）。内容を確認してアップロードできます。`);
    } catch (e) {
      setPhase("error");
      setStatus(`文字起こしに失敗しました：${e instanceof Error ? e.message : String(e)}。字幕なしでアップロードできます。`);
    }
  }

  async function upload(withSubtitle: boolean) {
    if (!file || !title.trim()) return;
    const token = getToken();
    if (!token) { setStatus("先にチャンネルトークンを設定してください。"); return; }
    try {
      setPhase("uploading");
      setStatus("アップロード中です…");
      const form = new FormData();
      form.set("file", file);
      form.set("title", title.trim());
      if (description.trim()) form.set("description", description.trim());
      if (withSubtitle && vtt) {
        form.set("subtitle", new Blob([vtt], { type: "text/vtt" }), "subtitle.vtt");
      }
      const r = await fetch("/api/ai/videos", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      });
      const j = await r.json().catch(() => ({})) as { video?: { id?: number }; error?: string };
      if (!r.ok || !j.video?.id) throw new Error(j.error || `HTTP ${r.status}`);
      setResultUrl(`/watch/${j.video.id}`);
      setPhase("done");
      setStatus(withSubtitle && vtt ? "字幕つきでアップロードしました。" : "字幕なしでアップロードしました。");
    } catch (e) {
      setPhase("error");
      setStatus(`アップロードに失敗しました：${e instanceof Error ? e.message : String(e)}`);
    }
  }

  return (
    <div className="mx-auto max-w-[820px] px-4 py-8" data-testid="client-transcribe">
      <h1 className="text-xl font-bold">クライアント側文字起こし＋アップロード</h1>
      <p className="mt-2 text-sm leading-relaxed text-neutral-400">
        字幕の文字起こしは<strong className="text-neutral-200">あなたの端末（ブラウザ）</strong>で行います。
        サーバー側では文字起こしをしません。Whisper（transformers.js）がブラウザ内で動き、
        生成した字幕（WebVTT）を動画と一緒にアップロードします。
        端末が重い・失敗する場合は<strong className="text-neutral-200">そのまま字幕なしでアップロードして構いません</strong>（公開は字幕で止まりません）。
        API／CLI派は <code>tools/client-transcribe</code>（リポジトリ内）も使えます。
      </p>

      <section className="mt-6 rounded-xl bg-neutral-900 p-4 ring-1 ring-white/10">
        <h2 className="text-sm font-bold">1. チャンネルトークン</h2>
        {hasToken ? (
          <p className="mt-1 text-sm text-neutral-300">ログイン中のトークンを使用します。</p>
        ) : (
          <div className="mt-2 flex gap-2">
            <input
              value={tokenInput} onChange={(e) => setTokenInput(e.target.value)}
              placeholder="チャンネルトークン" type="password"
              className="w-full rounded-lg bg-neutral-800 px-3 py-2 text-sm outline-none ring-white/10 focus:ring-2"
            />
            <button
              type="button"
              className="btn-primary shrink-0 rounded-lg px-4 py-2 text-sm font-bold"
              onClick={() => { if (tokenInput.trim()) { setToken(tokenInput.trim()); setHasToken(true); } }}
            >設定</button>
          </div>
        )}
      </section>

      <section className="mt-4 rounded-xl bg-neutral-900 p-4 ring-1 ring-white/10">
        <h2 className="text-sm font-bold">2. 動画とタイトル</h2>
        <input ref={fileRef} type="file" accept="video/*" className="mt-2 block text-sm"
          onChange={(e) => { setFile(e.target.files?.[0] || null); setVtt(null); setPhase("idle"); setStatus(""); }} />
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="タイトル（必須）"
          className="mt-3 w-full rounded-lg bg-neutral-800 px-3 py-2 text-sm outline-none ring-white/10 focus:ring-2" />
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="説明（任意）" rows={3}
          className="mt-2 w-full rounded-lg bg-neutral-800 px-3 py-2 text-sm outline-none ring-white/10 focus:ring-2" />
      </section>

      <section className="mt-4 rounded-xl bg-neutral-900 p-4 ring-1 ring-white/10">
        <h2 className="text-sm font-bold">3. 端末で文字起こし（任意・ベストエフォート）</h2>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <select value={model} onChange={(e) => setModel(e.target.value)}
            className="rounded-lg bg-neutral-800 px-3 py-2 text-sm outline-none">
            {MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
          <button type="button" disabled={!file || busy} onClick={runTranscribe}
            className="btn-primary rounded-lg px-4 py-2 text-sm font-bold disabled:opacity-40">
            この端末で文字起こし
          </button>
          {progress !== null && <span className="text-sm text-neutral-400">モデル取得 {progress}%</span>}
        </div>
        {status && <p className="mt-3 whitespace-pre-wrap text-sm text-neutral-300" role="status">{status}</p>}
        {vtt && (
          <>
            <pre className="mt-3 max-h-56 overflow-auto rounded-lg bg-black/40 p-3 text-xs leading-relaxed text-neutral-300">{vtt}</pre>
            <button type="button" className="mt-2 rounded-lg bg-neutral-800 px-3 py-1.5 text-xs font-bold"
              onClick={() => {
                const url = URL.createObjectURL(new Blob([vtt], { type: "text/vtt" }));
                const a = document.createElement("a");
                a.href = url; a.download = "subtitle.vtt"; a.click();
                setTimeout(() => URL.revokeObjectURL(url), 5000);
              }}>
              字幕をファイルとして書き出す（.vtt）
            </button>
            <p className="mt-1 text-xs text-neutral-500">書き出したファイルは、下の「既存の動画へ字幕ファイルを付ける」や API／MCP から後から付けることもできます。</p>
          </>
        )}
      </section>

      <section className="mt-4 rounded-xl bg-neutral-900 p-4 ring-1 ring-white/10">
        <h2 className="text-sm font-bold">4. アップロード</h2>
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" disabled={!file || !title.trim() || busy || !vtt} onClick={() => upload(true)}
            className="btn-primary rounded-lg px-4 py-2 text-sm font-bold disabled:opacity-40">
            字幕つきでアップロード
          </button>
          <button type="button" disabled={!file || !title.trim() || busy} onClick={() => upload(false)}
            className="rounded-lg bg-neutral-800 px-4 py-2 text-sm font-bold disabled:opacity-40">
            字幕なしでアップロード
          </button>
        </div>
        {resultUrl && (
          <p className="mt-3 text-sm">公開しました：<Link className="text-blue-400 hover:underline" href={resultUrl}>{resultUrl}</Link></p>
        )}
      </section>

      <section className="mt-4 rounded-xl bg-neutral-900 p-4 ring-1 ring-white/10">
        <h2 className="text-sm font-bold">5. 既存の動画へ字幕ファイルを付ける</h2>
        <p className="mt-1 text-sm text-neutral-400">
          すでに文字起こし済みのファイル（.srt / .vtt / .txt）を、公開済みの自分の動画へ後から付けられます。
          平文テキスト（.txt）は動画の長さに均等配置して字幕化され、原文は文字起こしテキストとしても保存されます。
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input value={attachId} onChange={(e) => setAttachId(e.target.value)} placeholder="動画ID" inputMode="numeric"
            className="w-28 rounded-lg bg-neutral-800 px-3 py-2 text-sm outline-none ring-white/10 focus:ring-2" />
          <input type="file" accept=".srt,.vtt,.txt" className="text-sm"
            onChange={(e) => setAttachFile(e.target.files?.[0] || null)} />
          <button type="button" disabled={!attachId || !attachFile || attachBusy}
            className="btn-primary rounded-lg px-4 py-2 text-sm font-bold disabled:opacity-40"
            onClick={async () => {
              const token = getToken();
              if (!token || !attachFile) { setAttachStatus("先にチャンネルトークンを設定してください。"); return; }
              try {
                setAttachBusy(true);
                setAttachStatus("送信中…");
                const form = new FormData();
                form.set("subtitle", attachFile);
                const r = await fetch(`/api/ai/videos/${Number(attachId)}/subtitle`, {
                  method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form,
                });
                const j = await r.json().catch(() => ({})) as { error?: string };
                if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
                setAttachStatus(`動画 ${attachId} に字幕を付けました。`);
              } catch (e) {
                setAttachStatus(`失敗しました：${e instanceof Error ? e.message : String(e)}`);
              } finally { setAttachBusy(false); }
            }}>
            字幕を付ける
          </button>
        </div>
        {attachStatus && <p className="mt-2 text-sm text-neutral-300" role="status">{attachStatus}</p>}
      </section>

      <section className="mt-4 rounded-xl bg-neutral-900 p-4 ring-1 ring-white/10" data-testid="transcript-paste">
        <h2 className="text-sm font-bold">6. 文字稿テキストを貼り付けてアップロード</h2>
        <p className="mt-1 text-sm text-neutral-400">
          ファイルがなくても、文字稿をそのまま貼り付けて自分の動画へ付けられます。形式は txt（平文の文字稿：動画の長さに均等配置して字幕化し、原文を文字起こしテキストとして保存）／srt／vtt から選べます。動画IDは上の「5.」と同じ欄を使います。
        </p>
        <select value={pasteFormat} onChange={(e) => setPasteFormat(e.target.value as "txt" | "srt" | "vtt")} className="mt-2 rounded-lg bg-neutral-800 px-3 py-2 text-sm outline-none">
          <option value="txt">txt（平文の文字稿）</option>
          <option value="srt">srt</option>
          <option value="vtt">vtt</option>
        </select>
        <textarea value={pasteText} onChange={(e) => setPasteText(e.target.value)} rows={8} placeholder="ここに文字稿・字幕テキストを貼り付け"
          className="mt-2 w-full rounded-lg bg-neutral-800 px-3 py-2 text-sm outline-none ring-white/10 focus:ring-2" />
        <button type="button" disabled={!attachId || !pasteText.trim() || pasteBusy}
          className="btn-primary mt-2 rounded-lg px-4 py-2 text-sm font-bold disabled:opacity-40"
          onClick={async () => {
            const token = getToken();
            if (!token) { setPasteStatus("先にチャンネルトークンを設定してください。"); return; }
            try {
              setPasteBusy(true); setPasteStatus("送信中…");
              const r = await fetch(`/api/ai/videos/${Number(attachId)}/subtitle`, {
                method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
                body: JSON.stringify({ subtitle_text: pasteText, subtitle_format: pasteFormat }),
              });
              const j = await r.json().catch(() => ({})) as { error?: string };
              if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
              setPasteStatus(`動画 ${attachId} に文字稿を付けました。再生ページで字幕と文字起こしが表示されます。`);
            } catch (e) { setPasteStatus(`失敗しました：${e instanceof Error ? e.message : String(e)}`); }
            finally { setPasteBusy(false); }
          }}>
          文字稿をアップロード
        </button>
        {pasteStatus && <p className="mt-2 text-sm text-neutral-300" role="status">{pasteStatus}</p>}
      </section>
    </div>
  );
}
