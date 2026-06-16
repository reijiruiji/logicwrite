import { useState } from "react";

const API_BASE = import.meta.env?.VITE_API_BASE ?? "";

const FEATURES_FREE = [
  "1日5回まで無料",
  "論理整理（8パターン検出）",
  "10言語翻訳 + 自由入力",
  "変換履歴（最大50件）",
];

const FEATURES_PRO = [
  "論理整理 + 翻訳 無制限",
  "8種のパターン自動検出",
  "10言語対応 + 任意言語入力",
  "補足入力で即座に再翻訳",
  "変換履歴・パターンレポート",
  "ドラッグ選択で部分処理",
  "いつでもキャンセル可能",
];

const COMPARISONS = [
  { feature: "翻訳前の論理整理", logicwrite: true, deepl: false, google: false },
  { feature: "主語省略・述語曖昧の検出", logicwrite: true, deepl: false, google: false },
  { feature: "修正箇所をdiff表示", logicwrite: true, deepl: false, google: false },
  { feature: "補足コンテキストで再翻訳", logicwrite: true, deepl: false, google: false },
  { feature: "多言語翻訳", logicwrite: true, deepl: true, google: true },
  { feature: "日本語 → 英語", logicwrite: true, deepl: true, google: true },
  { feature: "無料プランあり", logicwrite: true, deepl: true, google: true },
];

const TESTIMONIALS = [
  {
    text: "英語メールで「何を言いたいのか分からない」と言われ続けていたのが解消された。",
    author: "IT企業 プロジェクトマネージャー",
  },
  {
    text: "ASD傾向があって文章が圧縮されがち。翻訳前に論理を整えてくれるのが助かる。",
    author: "フリーランス翻訳者",
  },
  {
    text: "DeepLで翻訳しても意図が伝わらなかった理由が分かった。日本語の論理が崩れていた。",
    author: "外資系企業 マーケター",
  },
];

function Check({ ok }) {
  if (ok === true) return <span style={{ color: "#51cf66", fontSize: 16 }}>✓</span>;
  if (ok === false) return <span style={{ color: "#484f58", fontSize: 16 }}>—</span>;
  return null;
}

export default function PricingPage({ onStartFree, onUpgrade: onUpgradeProp }) {
  const [upgrading, setUpgrading] = useState(false);
  const [error, setError] = useState(null);

  async function handleUpgrade() {
    setUpgrading(true);
    setError(null);
    try {
      const currentUrl = window.location.href.split("?")[0];
      const res = await fetch(`${API_BASE}/api/create-checkout-session`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          successUrl: `${currentUrl}?success=true&session_id={CHECKOUT_SESSION_ID}`,
          cancelUrl: currentUrl,
        }),
      });
      const data = await res.json();
      if (data.url) window.location.href = data.url;
      else throw new Error(data.error || "決済セッションの作成に失敗しました。");
    } catch (e) {
      setError(e.message);
    } finally {
      setUpgrading(false);
    }
  }

  const upgrade = onUpgradeProp ?? handleUpgrade;

  return (
    <div style={{ minHeight: "100vh", background: "#0d1117", color: "#c9d1d9", fontFamily: "'Noto Sans JP', 'Helvetica Neue', sans-serif" }}>

      {/* Nav */}
      <div style={{ borderBottom: "1px solid #21262d", padding: "16px 32px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={{ fontSize: 20, fontWeight: 900, color: "#fff", fontFamily: "'JetBrains Mono', monospace" }}>LogicWrite</span>
        <div style={{ display: "flex", gap: 12 }}>
          {onStartFree && (
            <button onClick={onStartFree} style={{ background: "transparent", color: "#8b949e", border: "1px solid #30363d", borderRadius: 6, padding: "6px 16px", fontSize: 13, cursor: "pointer" }}>
              無料で試す
            </button>
          )}
          <button onClick={upgrade} disabled={upgrading} style={{ background: "#238636", color: "#fff", border: "none", borderRadius: 6, padding: "6px 16px", fontSize: 13, fontWeight: 700, cursor: upgrading ? "default" : "pointer" }}>
            Proプランへ
          </button>
        </div>
      </div>

      <div style={{ maxWidth: 900, margin: "0 auto", padding: "60px 24px" }}>

        {/* Social proof numbers */}
        <div style={{ display: "flex", justifyContent: "center", gap: 32, marginBottom: 48, flexWrap: "wrap" }}>
          {[
            { num: "8種", label: "論理崩れパターン検出" },
            { num: "10+", label: "対応言語" },
            { num: "30日", label: "返金保証" },
          ].map(s => (
            <div key={s.label} style={{ textAlign: "center" }}>
              <div style={{ fontSize: 28, fontWeight: 900, color: "#58a6ff", fontFamily: "monospace" }}>{s.num}</div>
              <div style={{ fontSize: 11, color: "#484f58", marginTop: 2 }}>{s.label}</div>
            </div>
          ))}
        </div>

        {/* Hero */}
        <div style={{ textAlign: "center", marginBottom: 72 }}>
          <div style={{ display: "inline-block", background: "#1f4a8a22", border: "1px solid #388bfd44", borderRadius: 20, padding: "4px 16px", fontSize: 12, color: "#58a6ff", marginBottom: 20 }}>
            DeepLとの違いは「翻訳前に論理を直すこと」
          </div>
          <h1 style={{ fontSize: 42, fontWeight: 900, color: "#fff", lineHeight: 1.2, margin: "0 0 20px" }}>
            あなたの文章、<br />
            <span style={{ color: "#58a6ff" }}>意図通りに</span>伝わっていますか？
          </h1>
          <p style={{ fontSize: 16, color: "#8b949e", lineHeight: 1.8, maxWidth: 560, margin: "0 auto 20px" }}>
            日本語の省略・主語抜け・論理の飛躍を自動検出して修正してから翻訳。
            圧縮された思考を、世界に通じる言葉へ。
          </p>

          {/* ROI callout */}
          <div style={{ background: "#161b22", border: "1px solid #238636", borderRadius: 10, padding: "14px 20px", display: "inline-block", marginBottom: 28, textAlign: "left" }}>
            <div style={{ fontSize: 13, color: "#51cf66", fontWeight: 700 }}>💡 なぜLogicWriteが必要か</div>
            <div style={{ fontSize: 13, color: "#8b949e", marginTop: 6, lineHeight: 1.6 }}>
              英語ビジネスメールの「意図が伝わらない」問題の多くは、<br />
              翻訳の精度ではなく<strong style={{ color: "#c9d1d9" }}>原文の論理崩れ</strong>が原因です。<br />
              DeepLで翻訳しても通じない — その理由がここにあります。
            </div>
          </div>

          <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
            {onStartFree && (
              <button
                onClick={onStartFree}
                style={{ background: "#21262d", color: "#c9d1d9", border: "1px solid #30363d", borderRadius: 8, padding: "13px 28px", fontSize: 15, cursor: "pointer" }}
              >
                無料で5回試す（カード不要）
              </button>
            )}
            <button
              onClick={upgrade}
              disabled={upgrading}
              style={{ background: "#238636", color: "#fff", border: "none", borderRadius: 8, padding: "13px 28px", fontSize: 15, fontWeight: 700, cursor: upgrading ? "default" : "pointer" }}
            >
              Proプランを始める →
            </button>
          </div>
          <div style={{ fontSize: 12, color: "#484f58", marginTop: 10 }}>30日間返金保証 · いつでもキャンセル可能 · 初月から使い放題</div>
          {error && <div style={{ color: "#ff6b6b", fontSize: 13, marginTop: 12 }}>{error}</div>}
        </div>

        {/* Comparison table */}
        <div style={{ marginBottom: 72 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: "#8b949e", letterSpacing: 2, textTransform: "uppercase", textAlign: "center", marginBottom: 24 }}>競合比較</div>
          <div style={{ background: "#161b22", border: "1px solid #21262d", borderRadius: 12, overflow: "hidden" }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", background: "#0d1117", borderBottom: "1px solid #21262d" }}>
              {["機能", "LogicWrite", "DeepL", "Google翻訳"].map((h, i) => (
                <div key={h} style={{ padding: "12px 16px", fontSize: 12, fontWeight: 700, color: i === 1 ? "#58a6ff" : "#8b949e", textAlign: i === 0 ? "left" : "center" }}>{h}</div>
              ))}
            </div>
            {COMPARISONS.map((row, i) => (
              <div key={row.feature} style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", borderBottom: i < COMPARISONS.length - 1 ? "1px solid #21262d" : "none" }}>
                <div style={{ padding: "12px 16px", fontSize: 13, color: "#c9d1d9" }}>{row.feature}</div>
                {[row.logicwrite, row.deepl, row.google].map((ok, j) => (
                  <div key={j} style={{ padding: "12px 16px", textAlign: "center", background: j === 0 ? "#0f2d1a22" : "transparent" }}>
                    <Check ok={ok} />
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>

        {/* Pricing */}
        <div style={{ marginBottom: 72 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: "#8b949e", letterSpacing: 2, textTransform: "uppercase", textAlign: "center", marginBottom: 24 }}>料金プラン</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>

            {/* Free */}
            <div style={{ background: "#161b22", border: "1px solid #21262d", borderRadius: 12, padding: "28px 24px" }}>
              <div style={{ fontSize: 13, color: "#8b949e", marginBottom: 8 }}>Free</div>
              <div style={{ fontSize: 36, fontWeight: 900, color: "#fff", marginBottom: 4 }}>
                ¥0<span style={{ fontSize: 14, fontWeight: 400, color: "#8b949e" }}>/月</span>
              </div>
              <div style={{ fontSize: 12, color: "#484f58", marginBottom: 24 }}>クレカ不要</div>
              {FEATURES_FREE.map(f => (
                <div key={f} style={{ display: "flex", alignItems: "flex-start", gap: 8, marginBottom: 10, fontSize: 13, color: "#8b949e" }}>
                  <span style={{ color: "#484f58", flexShrink: 0, marginTop: 1 }}>✓</span> {f}
                </div>
              ))}
              {onStartFree && (
                <button onClick={onStartFree} style={{ width: "100%", marginTop: 20, background: "#21262d", color: "#c9d1d9", border: "1px solid #30363d", borderRadius: 8, padding: "11px", fontSize: 14, cursor: "pointer" }}>
                  無料で始める
                </button>
              )}
            </div>

            {/* Pro */}
            <div style={{ background: "#0f2d1a", border: "2px solid #238636", borderRadius: 12, padding: "28px 24px", position: "relative" }}>
              <div style={{ position: "absolute", top: -12, left: "50%", transform: "translateX(-50%)", background: "#238636", color: "#fff", fontSize: 11, fontWeight: 700, padding: "3px 14px", borderRadius: 20 }}>
                おすすめ
              </div>
              <div style={{ fontSize: 13, color: "#51cf66", marginBottom: 8 }}>Pro</div>
              <div style={{ fontSize: 36, fontWeight: 900, color: "#fff", marginBottom: 4 }}>
                ¥1,980<span style={{ fontSize: 14, fontWeight: 400, color: "#8b949e" }}>/月</span>
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 20 }}>
                <span style={{ fontSize: 11, background: "#1a4731", color: "#51cf66", borderRadius: 20, padding: "2px 10px" }}>30日返金保証</span>
                <span style={{ fontSize: 11, background: "#21262d", color: "#8b949e", borderRadius: 20, padding: "2px 10px" }}>いつでもキャンセル</span>
              </div>
              {FEATURES_PRO.map(f => (
                <div key={f} style={{ display: "flex", alignItems: "flex-start", gap: 8, marginBottom: 10, fontSize: 13, color: "#c9d1d9" }}>
                  <span style={{ color: "#51cf66", flexShrink: 0, marginTop: 1 }}>✓</span> {f}
                </div>
              ))}
              <button
                onClick={upgrade}
                disabled={upgrading}
                style={{ width: "100%", marginTop: 20, background: upgrading ? "#1f4a8a" : "#238636", color: "#fff", border: "none", borderRadius: 8, padding: "13px", fontSize: 15, fontWeight: 700, cursor: upgrading ? "default" : "pointer" }}
              >
                {upgrading ? "処理中..." : "Proプランを始める →"}
              </button>
            </div>
          </div>
        </div>

        {/* Testimonials */}
        <div style={{ marginBottom: 72 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: "#8b949e", letterSpacing: 2, textTransform: "uppercase", textAlign: "center", marginBottom: 24 }}>ユーザーの声</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16 }}>
            {TESTIMONIALS.map((t, i) => (
              <div key={i} style={{ background: "#161b22", border: "1px solid #21262d", borderRadius: 10, padding: "20px" }}>
                <div style={{ fontSize: 13, color: "#c9d1d9", lineHeight: 1.7, marginBottom: 12 }}>「{t.text}」</div>
                <div style={{ fontSize: 11, color: "#484f58" }}>— {t.author}</div>
              </div>
            ))}
          </div>
        </div>

        {/* FAQ */}
        <div style={{ marginBottom: 60 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: "#8b949e", letterSpacing: 2, textTransform: "uppercase", textAlign: "center", marginBottom: 24 }}>よくある質問</div>
          {[
            { q: "DeepLと何が違いますか？", a: "DeepLは入力文をそのまま翻訳します。LogicWriteは翻訳前に「主語が抜けていないか」「論理が飛躍していないか」を検出して文章を整えてから翻訳します。意図が伝わらない問題の多くは翻訳の質ではなく、原文の論理崩れが原因です。" },
            { q: "対応言語は何ですか？", a: "プリセットで10言語（英語・中国語簡体/繁体・日本語・韓国語・スペイン語・フランス語・ドイツ語・ポルトガル語・タイ語）に対応。テキスト入力で任意の言語（アラビア語・ベトナム語など）も指定できます。" },
            { q: "いつでもキャンセルできますか？", a: "はい。Stripeの管理画面からいつでもキャンセルできます。キャンセル後も月末まではProプランとして使用できます。" },
            { q: "どんな人に向いていますか？", a: "ASD傾向や日本語省略癖のある方、英語ビジネスメールで意図が伝わらない日本人グローバルワーカー、中国語的思考で文章を書く方に特に有効です。" },
          ].map((item, i) => (
            <div key={i} style={{ background: "#161b22", border: "1px solid #21262d", borderRadius: 8, padding: "16px 20px", marginBottom: 8 }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: "#e6edf3", marginBottom: 8 }}>Q. {item.q}</div>
              <div style={{ fontSize: 13, color: "#8b949e", lineHeight: 1.7 }}>{item.a}</div>
            </div>
          ))}
        </div>

        {/* Before/After example */}
        <div style={{ marginBottom: 72 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: "#8b949e", letterSpacing: 2, textTransform: "uppercase", textAlign: "center", marginBottom: 24 }}>実際の変換例</div>
          <div style={{ background: "#161b22", border: "1px solid #21262d", borderRadius: 12, overflow: "hidden" }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr" }}>
              <div style={{ padding: "20px 24px", borderRight: "1px solid #21262d" }}>
                <div style={{ fontSize: 11, color: "#ff6b6b", fontWeight: 700, marginBottom: 10 }}>❌ DeepLにそのまま入れた場合</div>
                <div style={{ fontSize: 12, color: "#8b949e", marginBottom: 8, fontStyle: "italic" }}>原文（日本語）:</div>
                <div style={{ fontSize: 13, color: "#c9d1d9", lineHeight: 1.7, marginBottom: 12, background: "#0d1117", borderRadius: 6, padding: "10px 12px" }}>
                  部長、報告します。先週の案件、確認作業完了しました。問題が発生しましたが対処済みです。
                </div>
                <div style={{ fontSize: 12, color: "#8b949e", marginBottom: 8, fontStyle: "italic" }}>DeepL翻訳結果:</div>
                <div style={{ fontSize: 13, color: "#ff6b6b44", lineHeight: 1.7, background: "#2d151522", borderRadius: 6, padding: "10px 12px" }}>
                  "Manager, I would like to report. Last week's case, the confirmation work has been completed. A problem occurred, but it has been dealt with."
                  <div style={{ fontSize: 11, color: "#ff6b6b", marginTop: 8 }}>← 主語が "I" か "we" か不明。"case" は文脈不明。受け取る側が混乱する。</div>
                </div>
              </div>
              <div style={{ padding: "20px 24px" }}>
                <div style={{ fontSize: 11, color: "#51cf66", fontWeight: 700, marginBottom: 10 }}>✓ LogicWriteで論理整理→翻訳</div>
                <div style={{ fontSize: 12, color: "#8b949e", marginBottom: 8, fontStyle: "italic" }}>論理整理後:</div>
                <div style={{ fontSize: 13, color: "#c9d1d9", lineHeight: 1.7, marginBottom: 12, background: "#0f2d1a", borderRadius: 6, padding: "10px 12px" }}>
                  部長、先週担当した○○案件について報告いたします。確認作業は完了しました。途中で問題が発生しましたが、すでに対処済みです。
                </div>
                <div style={{ fontSize: 12, color: "#8b949e", marginBottom: 8, fontStyle: "italic" }}>翻訳結果:</div>
                <div style={{ fontSize: 13, color: "#51cf66", lineHeight: 1.7, background: "#0f2d1a", borderRadius: 6, padding: "10px 12px" }}>
                  "Manager, I am writing to report on the [project name] assignment I handled last week. The review process has been completed. An issue arose during the process, but it has already been resolved."
                  <div style={{ fontSize: 11, color: "#51cf66aa", marginTop: 8 }}>← 主語明確・文脈完結・受け取る側が即理解できる</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Final CTA */}
        <div style={{ textAlign: "center", background: "#161b22", border: "1px solid #238636", borderRadius: 16, padding: "40px 32px" }}>
          <div style={{ fontSize: 24, fontWeight: 900, color: "#fff", marginBottom: 8 }}>今すぐ始めましょう</div>
          <div style={{ fontSize: 14, color: "#8b949e", marginBottom: 8 }}>まずは無料で5回試せます。気に入ったらProプランへ。</div>
          <div style={{ fontSize: 12, color: "#484f58", marginBottom: 28 }}>30日間返金保証 · いつでもキャンセル可能 · カード不要で試せる</div>
          <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
            {onStartFree && (
              <button onClick={onStartFree} style={{ background: "#21262d", color: "#c9d1d9", border: "1px solid #30363d", borderRadius: 8, padding: "13px 28px", fontSize: 15, cursor: "pointer" }}>
                無料で試す（カード不要）
              </button>
            )}
            <button onClick={upgrade} disabled={upgrading} style={{ background: "#238636", color: "#fff", border: "none", borderRadius: 8, padding: "13px 28px", fontSize: 15, fontWeight: 700, cursor: upgrading ? "default" : "pointer" }}>
              Proプランで始める ¥1,980/月 →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
