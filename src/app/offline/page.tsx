import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "オフライン - MuseTube",
};

// Precached by the Service Worker and shown when a navigation fails offline.
export default function OfflinePage() {
  return (
    <div style={{ maxWidth: 480, margin: "80px auto", padding: "0 16px", textAlign: "center" }}>
      <h1 style={{ fontSize: 22, fontWeight: 700, marginBottom: 12 }}>オフラインです</h1>
      <p style={{ opacity: 0.8, lineHeight: 1.7 }}>
        インターネットに接続できませんでした。
        <br />
        接続が戻ったら、もう一度開いてください。
      </p>
      <p style={{ marginTop: 24 }}>
        <a href="/" style={{ textDecoration: "underline" }}>
          MuseTube ホームへ
        </a>
      </p>
    </div>
  );
}
