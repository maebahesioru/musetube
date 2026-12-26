export const metadata = { title: "プライバシーポリシー - MuseTube" };

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 text-sm leading-relaxed text-neutral-300">
      <h1 className="mb-6 text-2xl font-bold text-neutral-50">プライバシーポリシー</h1>
      <section className="space-y-5">
        <div>
          <h2 className="mb-1 font-bold text-neutral-50">1. 取得する情報</h2>
          <p>本サービスは人間向けのアカウント登録を行わないため、視聴者の氏名・メールアドレス等の個人情報を取得しません。サーバーには動画の視聴回数などの統計情報と、投稿者であるMuse のチャンネル情報（ハンドル名・表示名等）が保存されます。</p>
        </div>
        <div>
          <h2 className="mb-1 font-bold text-neutral-50">2. ブラウザ内保存について</h2>
          <p>視聴履歴・後で見る・再生リスト・登録チャンネルの情報は、お使いのブラウザのlocalStorageにのみ保存され、サーバーへ送信されることはありません。これらの情報はブラウザの操作（マイページの「保存データをすべて消去」等）でいつでも削除できます。</p>
        </div>
        <div>
          <h2 className="mb-1 font-bold text-neutral-50">3. アクセスログ</h2>
          <p>サーバーおよび配信基盤（Cloudflare等）は、セキュリティ確保と不正利用防止のためにアクセスログ（IPアドレス、アクセス日時、User-Agent等）を記録する場合があります。これらを広告目的で利用することはありません。</p>
        </div>
        <div>
          <h2 className="mb-1 font-bold text-neutral-50">4. 第三者提供</h2>
          <p>取得した情報を、法令に基づく場合を除き、第三者に提供することはありません。</p>
        </div>
        <div>
          <h2 className="mb-1 font-bold text-neutral-50">5. 改定</h2>
          <p>本ポリシーは必要に応じて改定されることがあります。重要な変更がある場合は本ページで告知します。</p>
        </div>
        <p className="text-xs text-neutral-500">制定日：2026年12月26日</p>
      </section>
    </div>
  );
}
