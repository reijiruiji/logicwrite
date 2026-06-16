import { useState, useEffect } from "react";

// ── Config ───────────────────────────────────────────────────────────────────

const API_BASE = import.meta.env?.VITE_API_BASE ?? "";
const SESSION_KEY = "lw_session";
const PLAN_TOKEN_KEY = "lw_plan_token";
const HISTORY_KEY = "lw_history";
const FREE_LIMIT = 5;
const TIMEOUT_MS = 30_000;
const EMAIL_BONUS = 3;

// 実例テキスト：日本語圧縮文の典型例（主語省略・述語曖昧・接続詞欠如）
const EXAMPLE_INPUT = "部長、報告します。先週の案件、確認作業完了しました。問題が発生しましたが対処済みです。ただ追加確認が必要かもしれません。よろしくお願いします。";
const EXAMPLE_LANG = "English";

const LANGUAGES = [
  { label: "英語", value: "English" },
  { label: "中国語（簡）", value: "Simplified Chinese" },
  { label: "中国語（繁）", value: "Traditional Chinese" },
  { label: "日本語", value: "Japanese" },
  { label: "韓国語", value: "Korean" },
  { label: "スペイン語", value: "Spanish" },
  { label: "フランス語", value: "French" },
  { label: "ドイツ語", value: "German" },
  { label: "ポルトガル語", value: "Portuguese" },
  { label: "タイ語", value: "Thai" },
];

const PATTERN_COLORS = {
  "主語省略": "#e64980",
  "述語曖昧": "#f76707",
  "根拠なし": "#ae3ec9",
  "接続詞欠如": "#1971c2",
  "主題のみ": "#e67700",
  "感情語": "#d9480f",
  "冗長": "#087f5b",
  "受動態逃避": "#5f3dc4",
};

// ── Util ─────────────────────────────────────────────────────────────────────

function getOrCreateSessionId() {
  let id = localStorage.getItem(SESSION_KEY);
  if (!id) { id = crypto.randomUUID(); localStorage.setItem(SESSION_KEY, id); }
  return id;
}

// ── Components ───────────────────────────────────────────────────────────────

function Spinner() {
  return (
    <span style={{ display: "inline-block", width: 14, height: 14, border: "2px solid #444", borderTop: "2px solid #58a6ff", borderRadius: "50%", animation: "spin 0.7s linear infinite", verticalAlign: "middle", marginRight: 8 }} />
  );
}

function DiffLine({ type, text }) {
  const styles = {
    del: { background: "#2d1515", color: "#ff6b6b", prefix: "－ " },
    add: { background: "#0f2d1a", color: "#51cf66", prefix: "＋ " },
    ctx: { background: "transparent", color: "#8b949e", prefix: "　 " },
  };
  const s = styles[type] || styles.ctx;
  return (
    <div style={{ background: s.background, color: s.color, fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: 13, padding: "3px 12px", lineHeight: 1.7, whiteSpace: "pre-wrap", wordBreak: "break-all" }}>
      {s.prefix}{text}
    </div>
  );
}

function PatternBadge({ name }) {
  const c = PATTERN_COLORS[name] || "#666";
  return (
    <span style={{ display: "inline-block", background: c + "22", color: c, border: `1px solid ${c}66`, borderRadius: 4, fontSize: 11, padding: "1px 8px", marginRight: 4, marginBottom: 4, fontWeight: 700 }}>
      {name}
    </span>
  );
}

function WarningBanner({ remaining, onUpgrade }) {
  if (remaining === null || remaining > 2) return null;
  const isCritical = remaining <= 1;
  return (
    <div style={{ background: isCritical ? "#2d1515" : "#2d2000", border: `1px solid ${isCritical ? "#ff6b6b" : "#ffd43b"}`, borderRadius: 8, padding: "10px 16px", marginBottom: 16, fontSize: 13, color: isCritical ? "#ff6b6b" : "#ffd43b", display: "flex", alignItems: "center", gap: 8 }}>
      <span>{isCritical ? "⚠️" : "💡"}</span>
      <span>{isCritical ? `残り${remaining}回です。` : `残り${remaining}回。無料枠の上限に近づいています。`}</span>
      <button onClick={onUpgrade} style={{ marginLeft: "auto", background: isCritical ? "#ff6b6b" : "#238636", color: "#fff", border: "none", borderRadius: 4, padding: "2px 10px", fontSize: 12, cursor: "pointer", fontWeight: 700 }}>アップグレード</button>
    </div>
  );
}

function ErrorBox({ message, onRetry }) {
  return (
    <div style={{ background: "#2d1515", border: "1px solid #ff6b6b", borderRadius: 8, padding: "16px 20px", marginBottom: 16 }}>
      <div style={{ color: "#ff6b6b", fontWeight: 700, marginBottom: 6, fontSize: 14 }}>⚠️ エラーが発生しました</div>
      <div style={{ color: "#c9d1d9", fontSize: 13, marginBottom: 12, lineHeight: 1.6 }}>{message}</div>
      <button onClick={onRetry} style={{ background: "#21262d", color: "#c9d1d9", border: "1px solid #30363d", borderRadius: 6, padding: "6px 16px", fontSize: 12, cursor: "pointer" }}>
        もう一度試す
      </button>
    </div>
  );
}

function LoadingCard() {
  return (
    <div style={{ marginBottom: 16 }}>
      {[
        { label: "STEP 1 — 論理整理", desc: "論理崩れを検出・修正しています..." },
        { label: "STEP 2 — 翻訳", desc: "整理した文章を翻訳しています..." },
      ].map((s, i) => (
        <div key={i} style={{ background: "#161b22", border: "1px solid #388bfd", borderRadius: 8, padding: "12px 16px", marginBottom: 8, display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ width: 24, height: 24, borderRadius: "50%", background: "#1f4a8a", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <Spinner />
          </div>
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: "#58a6ff" }}>{s.label}</div>
            <div style={{ fontSize: 11, color: "#6e7681", marginTop: 2 }}>{s.desc}</div>
          </div>
        </div>
      ))}
    </div>
  );
}

function EmailGate({ onSuccess, onSkip }) {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    if (!email.trim()) return;
    setLoading(true);
    setErr("");
    try {
      const sessionId = localStorage.getItem(SESSION_KEY) || "";
      const res = await fetch(`${API_BASE}/api/register-email`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Session-Id": sessionId },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) { setErr(data.error || "エラーが発生しました。"); return; }
      onSuccess(data.remaining);
    } catch {
      setErr("サーバーに接続できません。");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ minHeight: "100vh", background: "#0d1117", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ maxWidth: 420, width: "100%", padding: 24, textAlign: "center" }}>
        <div style={{ fontSize: 40, marginBottom: 12 }}>📬</div>
        <div style={{ fontSize: 20, fontWeight: 800, color: "#fff", marginBottom: 8 }}>無料枠を使い切りました</div>
        <div style={{ fontSize: 14, color: "#8b949e", marginBottom: 24, lineHeight: 1.7 }}>
          メールアドレスを教えていただければ、<br />
          <strong style={{ color: "#51cf66" }}>あと{EMAIL_BONUS}回無料</strong>で続けられます。
        </div>

        <form onSubmit={handleSubmit} style={{ marginBottom: 16 }}>
          <input
            type="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            placeholder="your@email.com"
            required
            style={{ width: "100%", background: "#161b22", border: "1px solid #30363d", borderRadius: 8, color: "#e6edf3", fontSize: 15, padding: "12px 14px", outline: "none", boxSizing: "border-box", fontFamily: "inherit", marginBottom: 10 }}
            onFocus={e => e.target.style.borderColor = "#388bfd"}
            onBlur={e => e.target.style.borderColor = "#30363d"}
          />
          {err && <div style={{ color: "#ff6b6b", fontSize: 12, marginBottom: 8 }}>{err}</div>}
          <button
            type="submit"
            disabled={loading || !email.trim()}
            style={{ width: "100%", background: loading ? "#1f4a8a" : "#238636", color: "#fff", border: "none", borderRadius: 8, padding: "13px", fontSize: 15, fontWeight: 700, cursor: loading ? "default" : "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}
          >
            {loading ? <><Spinner />確認中...</> : `あと${EMAIL_BONUS}回もらう →`}
          </button>
        </form>

        <div style={{ fontSize: 11, color: "#484f58", marginBottom: 20 }}>スパムは送りません。退会はいつでも可能。</div>

        <div style={{ background: "#161b22", border: "1px solid #21262d", borderRadius: 10, padding: "16px 20px", marginBottom: 20, textAlign: "left" }}>
          <div style={{ fontSize: 12, color: "#8b949e", marginBottom: 10 }}>それとも Proプランで無制限に：</div>
          {["論理整理＋翻訳 無制限", "8種のパターン検出", "変換履歴・パターンレポート"].map(f => (
            <div key={f} style={{ fontSize: 13, color: "#c9d1d9", marginBottom: 6, display: "flex", gap: 8 }}>
              <span style={{ color: "#51cf66" }}>✓</span>{f}
            </div>
          ))}
          <div style={{ marginTop: 12, fontSize: 22, fontWeight: 900, color: "#fff" }}>
            ¥1,980<span style={{ fontSize: 13, fontWeight: 400, color: "#8b949e" }}>/月</span>
          </div>
        </div>

        <button onClick={onSkip} style={{ width: "100%", background: "#1f4a8a", color: "#58a6ff", border: "none", borderRadius: 8, padding: "13px", fontSize: 14, fontWeight: 700, cursor: "pointer" }}>
          Proプランで始める →
        </button>

        <div style={{ marginTop: 16, fontSize: 12, color: "#484f58" }}>30日間返金保証つき</div>
      </div>
    </div>
  );
}

function ExitIntentPopup({ show, onClose, onUpgrade }) {
  if (!show) return null;
  return (
    <div
      style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.7)", zIndex: 2000, display: "flex", alignItems: "center", justifyContent: "center" }}
      onClick={onClose}
    >
      <div
        style={{ background: "#161b22", border: "1px solid #388bfd", borderRadius: 16, padding: "32px 28px", maxWidth: 380, width: "90%", textAlign: "center" }}
        onClick={e => e.stopPropagation()}
      >
        <div style={{ fontSize: 32, marginBottom: 12 }}>⏳</div>
        <div style={{ fontSize: 18, fontWeight: 800, color: "#fff", marginBottom: 10 }}>
          LogicWriteを閉じる前に…
        </div>
        <div style={{ fontSize: 13, color: "#8b949e", lineHeight: 1.7, marginBottom: 20 }}>
          DeepLで翻訳しても意図が伝わらない原因は、<br />
          多くの場合<strong style={{ color: "#58a6ff" }}>原文の論理崩れ</strong>です。<br />
          Proプランで制限なく続けられます。
        </div>
        <button
          onClick={onUpgrade}
          style={{ width: "100%", background: "#238636", color: "#fff", border: "none", borderRadius: 8, padding: "13px", fontSize: 15, fontWeight: 700, cursor: "pointer", marginBottom: 10 }}
        >
          Proプランで始める ¥1,980/月 →
        </button>
        <div style={{ fontSize: 12, color: "#484f58", marginBottom: 16 }}>30日間返金保証 · いつでもキャンセル可能</div>
        <button onClick={onClose} style={{ background: "none", border: "none", color: "#484f58", fontSize: 12, cursor: "pointer" }}>
          閉じる
        </button>
      </div>
    </div>
  );
}

function SelectionPopup({ popup, onProcess }) {
  if (!popup) return null;
  return (
    <div
      style={{ position: "fixed", left: popup.x, top: popup.y - 52, transform: "translateX(-50%)", background: "#1c2128", border: "1px solid #388bfd", borderRadius: 8, padding: "6px 10px", display: "flex", alignItems: "center", gap: 8, zIndex: 1000, boxShadow: "0 4px 20px rgba(0,0,0,0.6)" }}
      onMouseDown={e => e.stopPropagation()}
    >
      <span style={{ fontSize: 11, color: "#8b949e", maxWidth: 140, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        「{popup.text.slice(0, 24)}{popup.text.length > 24 ? "…" : ""}」
      </span>
      <button
        onClick={() => onProcess(popup.text)}
        style={{ background: "#1f4a8a", color: "#58a6ff", border: "none", borderRadius: 6, padding: "4px 12px", fontSize: 12, cursor: "pointer", fontWeight: 700, whiteSpace: "nowrap" }}
      >
        この部分を処理 ▶
      </button>
    </div>
  );
}

function HistoryView({ history, onClear }) {
  const [expanded, setExpanded] = useState(null);
  if (history.length === 0) {
    return (
      <div style={{ textAlign: "center", padding: "60px 0", color: "#484f58" }}>
        <div style={{ fontSize: 36, marginBottom: 12 }}>📭</div>
        <div style={{ fontSize: 14 }}>変換履歴がまだありません</div>
      </div>
    );
  }
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <span style={{ fontSize: 13, color: "#8b949e" }}>{history.length}件の履歴</span>
        <button onClick={onClear} style={{ background: "transparent", color: "#ff6b6b", border: "1px solid #ff6b6b44", borderRadius: 6, padding: "4px 12px", fontSize: 12, cursor: "pointer" }}>全削除</button>
      </div>
      {[...history].reverse().map(item => {
        const isOpen = expanded === item.id;
        return (
          <div key={item.id} style={{ background: "#161b22", border: "1px solid #21262d", borderRadius: 8, marginBottom: 8, overflow: "hidden" }}>
            <div onClick={() => setExpanded(isOpen ? null : item.id)} style={{ padding: "12px 16px", cursor: "pointer", display: "flex", alignItems: "center", gap: 12 }}>
              <span style={{ fontSize: 11, color: "#484f58", flexShrink: 0 }}>
                {new Date(item.timestamp).toLocaleString("ja-JP", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}
              </span>
              <span style={{ fontSize: 13, color: "#c9d1d9", flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {item.input.slice(0, 40)}{item.input.length > 40 ? "…" : ""}
              </span>
              <span style={{ fontSize: 11, color: "#388bfd", flexShrink: 0 }}>→ {item.targetLang}</span>
              {item.patterns.length > 0 && (
                <span style={{ fontSize: 11, background: "#2d1515", color: "#ff6b6b", borderRadius: 4, padding: "1px 6px", flexShrink: 0 }}>{item.patterns.length}件</span>
              )}
              <span style={{ color: "#484f58", fontSize: 12 }}>{isOpen ? "▲" : "▼"}</span>
            </div>
            {isOpen && (
              <div style={{ borderTop: "1px solid #21262d", padding: "12px 16px" }}>
                <div style={{ marginBottom: 10 }}>
                  <div style={{ fontSize: 11, color: "#8b949e", marginBottom: 4 }}>入力</div>
                  <div style={{ fontSize: 13, color: "#c9d1d9", lineHeight: 1.6, background: "#0d1117", borderRadius: 6, padding: "8px 12px" }}>{item.input}</div>
                </div>
                {item.patterns.length > 0 && (
                  <div style={{ marginBottom: 10 }}>
                    <div style={{ fontSize: 11, color: "#8b949e", marginBottom: 4 }}>検出パターン</div>
                    <div>{item.patterns.map((p, i) => <PatternBadge key={i} name={p.pattern} />)}</div>
                  </div>
                )}
                <div>
                  <div style={{ fontSize: 11, color: "#8b949e", marginBottom: 4 }}>翻訳（{item.targetLang}）</div>
                  <div style={{ fontSize: 13, color: "#e6edf3", lineHeight: 1.6, background: "#0d1117", borderRadius: 6, padding: "8px 12px" }}>{item.translation}</div>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function ReportView({ history }) {
  if (history.length === 0) {
    return (
      <div style={{ textAlign: "center", padding: "60px 0", color: "#484f58" }}>
        <div style={{ fontSize: 36, marginBottom: 12 }}>📊</div>
        <div style={{ fontSize: 14 }}>データがまだありません</div>
      </div>
    );
  }
  const patternCounts = {};
  let totalBefore = 0, totalAfter = 0;
  history.forEach(item => {
    item.patterns.forEach(p => { patternCounts[p.pattern] = (patternCounts[p.pattern] || 0) + 1; });
    totalBefore += item.tokenBefore || 0;
    totalAfter += item.tokenAfter || 0;
  });
  const sorted = Object.entries(patternCounts).sort((a, b) => b[1] - a[1]);
  const maxCount = sorted[0]?.[1] || 1;
  const totalPatterns = Object.values(patternCounts).reduce((a, b) => a + b, 0);
  const avgReduction = Math.round((totalBefore - totalAfter) / history.length);

  return (
    <div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12, marginBottom: 24 }}>
        {[
          { label: "総変換回数", value: history.length, unit: "回" },
          { label: "検出パターン総数", value: totalPatterns, unit: "件" },
          { label: "平均トークン削減", value: avgReduction, unit: "字" },
        ].map(s => (
          <div key={s.label} style={{ background: "#161b22", border: "1px solid #21262d", borderRadius: 8, padding: "16px", textAlign: "center" }}>
            <div style={{ fontSize: 28, fontWeight: 900, color: "#58a6ff", fontFamily: "monospace" }}>
              {s.value}<span style={{ fontSize: 14, color: "#8b949e", fontWeight: 400 }}>{s.unit}</span>
            </div>
            <div style={{ fontSize: 11, color: "#484f58", marginTop: 4 }}>{s.label}</div>
          </div>
        ))}
      </div>
      <div style={{ fontSize: 11, fontWeight: 700, color: "#8b949e", letterSpacing: 1, textTransform: "uppercase", marginBottom: 12 }}>よく出るパターン（ランキング）</div>
      {sorted.length === 0
        ? <div style={{ fontSize: 13, color: "#484f58" }}>論理崩れは検出されていません</div>
        : sorted.map(([name, count], i) => {
          const c = PATTERN_COLORS[name] || "#666";
          return (
            <div key={name} style={{ marginBottom: 12 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
                <span style={{ fontSize: 12, color: "#484f58", width: 16, textAlign: "right", flexShrink: 0 }}>#{i + 1}</span>
                <PatternBadge name={name} />
                <span style={{ fontSize: 12, color: "#8b949e", marginLeft: "auto" }}>{count}回</span>
              </div>
              <div style={{ marginLeft: 26, height: 6, background: "#21262d", borderRadius: 3, overflow: "hidden" }}>
                <div style={{ width: `${(count / maxCount) * 100}%`, height: "100%", background: c, borderRadius: 3, transition: "width 0.5s" }} />
              </div>
            </div>
          );
        })
      }
    </div>
  );
}

// ── HardStop (upgrade) screen ─────────────────────────────────────────────────

function UpgradeScreen({ onUpgrade, onReset }) {
  const [loading, setLoading] = useState(false);
  async function handleClick() {
    setLoading(true);
    await onUpgrade();
    setLoading(false);
  }
  return (
    <div style={{ minHeight: "100vh", background: "#0d1117", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ textAlign: "center", color: "#c9d1d9", maxWidth: 400, padding: 24 }}>
        <div style={{ fontSize: 48, marginBottom: 16 }}>🔒</div>
        <div style={{ fontSize: 22, fontWeight: 700, marginBottom: 8, color: "#fff" }}>無料枠を使い切りました</div>
        <div style={{ fontSize: 14, color: "#8b949e", marginBottom: 28, lineHeight: 1.6 }}>
          Proプランで制限なく使い続けられます。<br />
          DeepLとの違いは「翻訳前に論理を直すこと」。
        </div>

        <div style={{ background: "#161b22", border: "1px solid #238636", borderRadius: 12, padding: "24px 28px", marginBottom: 20 }}>
          <div style={{ fontSize: 13, color: "#8b949e", marginBottom: 4 }}>LogicWrite Pro</div>
          <div style={{ fontSize: 36, fontWeight: 900, color: "#fff", marginBottom: 4 }}>
            ¥1,980<span style={{ fontSize: 14, fontWeight: 400, color: "#8b949e" }}>/月</span>
          </div>
          <div style={{ fontSize: 12, color: "#484f58", marginBottom: 20 }}>いつでもキャンセル可能</div>
          {[
            "論理整理 + 翻訳 無制限",
            "8種のパターン検出",
            "10言語対応 + 自由入力",
            "変換履歴・パターンレポート",
            "補足入力で再翻訳",
          ].map(f => (
            <div key={f} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8, fontSize: 13, color: "#c9d1d9", textAlign: "left" }}>
              <span style={{ color: "#51cf66", flexShrink: 0 }}>✓</span> {f}
            </div>
          ))}
        </div>

        <button
          onClick={handleClick}
          disabled={loading}
          style={{ width: "100%", background: loading ? "#1f4a8a" : "#238636", color: "#fff", border: "none", borderRadius: 8, padding: "14px", fontSize: 16, fontWeight: 700, cursor: loading ? "default" : "pointer", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 12 }}
        >
          {loading ? <><Spinner />処理中...</> : "Proプランで始める →"}
        </button>

        <div style={{ fontSize: 12, color: "#484f58", cursor: "pointer" }} onClick={onReset}>
          ← デモに戻る（回数リセット）
        </div>
      </div>
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export default function LogicWrite() {
  const [sessionId] = useState(getOrCreateSessionId);
  const [planToken, setPlanToken] = useState(() => localStorage.getItem(PLAN_TOKEN_KEY) || "");
  const [isPro, setIsPro] = useState(false);
  const [remaining, setRemaining] = useState(FREE_LIMIT);
  const [serverOffline, setServerOffline] = useState(false);
  const [showEmailGate, setShowEmailGate] = useState(false);
  const [showExitIntent, setShowExitIntent] = useState(false);

  const [input, setText] = useState("");
  const [langInput, setLangInput] = useState("English");
  const [step1Result, setStep1Result] = useState(null);
  const [step2Result, setStep2Result] = useState(null);
  const [correctedText, setCorrectedText] = useState("");
  const [loading, setLoading] = useState(false);
  const [hardStop, setHardStop] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState(null);
  const [supplement, setSupplement] = useState("");
  const [supplementLoading, setSupplementLoading] = useState(false);
  const [selectionPopup, setSelectionPopup] = useState(null);
  const [tab, setTab] = useState("editor");
  const [history, setHistory] = useState(() => {
    try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]"); } catch { return []; }
  });

  // On mount: check usage from server + handle Stripe success redirect
  useEffect(() => {
    const headers = { "X-Session-Id": sessionId, "X-Plan-Token": planToken };

    fetch(`${API_BASE}/api/usage`, { headers })
      .then(r => r.json())
      .then(data => {
        setServerOffline(false);
        if (data.plan === "pro") { setIsPro(true); setRemaining(null); }
        else if (data.remaining !== undefined) {
          setRemaining(data.remaining);
          if (data.remaining <= 0) setHardStop(true);
        }
      })
      .catch(() => setServerOffline(true));

    const params = new URLSearchParams(window.location.search);
    const stripeSessionId = params.get("session_id");
    if (params.get("success") === "true" && stripeSessionId) {
      fetch(`${API_BASE}/api/verify-payment?session_id=${stripeSessionId}`)
        .then(r => r.json())
        .then(data => {
          if (data.planToken) {
            localStorage.setItem(PLAN_TOKEN_KEY, data.planToken);
            setPlanToken(data.planToken);
            setIsPro(true);
            setRemaining(null);
            setHardStop(false);
            window.history.replaceState({}, "", window.location.pathname);
          }
        })
        .catch(() => {});
    }
  }, []);

  // Click-away dismiss for selection popup
  useEffect(() => {
    function dismiss() { setSelectionPopup(null); }
    document.addEventListener("mousedown", dismiss);
    return () => document.removeEventListener("mousedown", dismiss);
  }, []);

  // Exit intent — fires once when mouse leaves toward browser chrome
  useEffect(() => {
    const shown = sessionStorage.getItem("lw_exit_shown");
    if (shown) return;
    function onMouseOut(e) {
      if (e.relatedTarget === null && e.clientY < 10) {
        setShowExitIntent(true);
        sessionStorage.setItem("lw_exit_shown", "1");
      }
    }
    document.addEventListener("mouseout", onMouseOut);
    return () => document.removeEventListener("mouseout", onMouseOut);
  }, []);

  // ── API helpers ─────────────────────────────────────────────────────────────

  function authHeaders() {
    return {
      "Content-Type": "application/json",
      "X-Session-Id": sessionId,
      "X-Plan-Token": planToken,
    };
  }

  async function fetchWithTimeout(url, opts) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(url, { ...opts, signal: ctrl.signal });
      return res;
    } catch (e) {
      if (e.name === "AbortError") throw new Error("タイムアウトしました（30秒）。もう一度試してください。");
      throw e;
    } finally {
      clearTimeout(timer);
    }
  }

  async function handleUpgrade() {
    const currentUrl = window.location.href.split("?")[0];
    try {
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
      setHardStop(false);
    }
  }

  // ── History ─────────────────────────────────────────────────────────────────

  function saveHistory(item) {
    setHistory(prev => {
      const next = [...prev, item].slice(-50);
      try { localStorage.setItem(HISTORY_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
  }

  // ── Run pipeline ─────────────────────────────────────────────────────────────

  async function runPipeline(text, isPartial = false) {
    if (remaining !== null && remaining <= 0) { setShowEmailGate(true); return; }
    if (text.length > 2000) { setError("入力は2,000文字以内にしてください。"); return; }
    if (!langInput.trim()) { setError("翻訳先の言語を指定してください。"); return; }

    setLoading(true);
    setError(null);
    setStep1Result(null);
    setStep2Result(null);
    setSupplement("");

    try {
      const res = await fetchWithTimeout(`${API_BASE}/api/run`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ input: text, targetLang: langInput }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        if (err.error === "free_limit_reached") {
          setRemaining(0);
          setHardStop(true);
          return;
        }
        throw new Error(`サーバーエラー (${res.status}): ${err.error || "不明なエラー"}`);
      }

      const data = await res.json();
      if (data.remaining !== undefined && data.remaining !== null) setRemaining(data.remaining);

      setStep1Result(data.step1);
      setCorrectedText(data.step1.after_lines?.join("\n") ?? text);
      setStep2Result(data.translation);

      saveHistory({
        id: Date.now(),
        timestamp: new Date().toISOString(),
        input: isPartial ? `[部分選択] ${text}` : text,
        targetLang: langInput,
        patterns: data.step1.detected_patterns || [],
        correctedText: data.step1.after_lines?.join("\n") ?? text,
        translation: data.translation,
        tokenBefore: data.step1.token_before || text.length,
        tokenAfter: data.step1.token_after || (data.step1.after_lines?.join("\n") ?? text).length,
      });

    } catch (e) {
      setError(e.message || "予期しないエラーが発生しました。もう一度試してください。");
    } finally {
      setLoading(false);
    }
  }

  async function handleRun() {
    if (!input.trim()) return;
    await runPipeline(input);
  }

  async function handleRunPartial(selectedText) {
    setSelectionPopup(null);
    await runPipeline(selectedText, true);
  }

  async function handleSupplement() {
    if (!supplement.trim() || !correctedText) return;
    setSupplementLoading(true);
    setError(null);
    try {
      const res = await fetchWithTimeout(`${API_BASE}/api/retranslate`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ correctedText, targetLang: langInput, supplement }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "サーバーエラーが発生しました。");
      }
      const data = await res.json();
      setStep2Result(data.translation);
      setSupplement("");
    } catch (e) {
      setError(e.message || "補足処理でエラーが発生しました。");
    } finally {
      setSupplementLoading(false);
    }
  }

  function handleCopy() {
    if (!step2Result) return;
    navigator.clipboard.writeText(step2Result);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function handleShare() {
    if (!step2Result) return;
    const before = input.slice(0, 60) + (input.length > 60 ? "…" : "");
    const after = step2Result.slice(0, 80) + (step2Result.length > 80 ? "…" : "");
    const tweet = `【日本語→論理整理→翻訳】\n\n原文: ${before}\n\n翻訳: ${after}\n\n#LogicWrite https://logicwrite.app`;
    window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(tweet)}`, "_blank");
  }

  function handleTryExample() {
    setText(EXAMPLE_INPUT);
    setLangInput(EXAMPLE_LANG);
    setStep1Result(null);
    setStep2Result(null);
    setError(null);
  }

  function handleTextareaMouseUp(e) {
    const ta = e.currentTarget;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    if (start !== end) {
      const selectedText = ta.value.slice(start, end).trim();
      if (selectedText) setSelectionPopup({ x: e.clientX, y: e.clientY, text: selectedText });
    }
  }

  // ── Render ───────────────────────────────────────────────────────────────────

  if (showEmailGate) {
    return (
      <EmailGate
        onSuccess={(newRemaining) => {
          setRemaining(newRemaining);
          setShowEmailGate(false);
        }}
        onSkip={() => {
          setShowEmailGate(false);
          setHardStop(true);
        }}
      />
    );
  }

  if (hardStop) {
    return (
      <UpgradeScreen
        onUpgrade={handleUpgrade}
        onReset={() => { setHardStop(false); setRemaining(FREE_LIMIT); }}
      />
    );
  }

  return (
    <>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      <SelectionPopup popup={selectionPopup} onProcess={handleRunPartial} />
      <ExitIntentPopup
        show={showExitIntent}
        onClose={() => setShowExitIntent(false)}
        onUpgrade={() => { setShowExitIntent(false); handleUpgrade(); }}
      />

      <div style={{ minHeight: "100vh", background: "#0d1117", color: "#c9d1d9", fontFamily: "'Noto Sans JP', 'Helvetica Neue', sans-serif" }}>

        {/* Header */}
        <div style={{ borderBottom: "1px solid #21262d", padding: "16px 24px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
            <span style={{ fontSize: 20, fontWeight: 900, color: "#fff", fontFamily: "'JetBrains Mono', monospace" }}>LogicWrite</span>
            {isPro
              ? <span style={{ fontSize: 11, color: "#51cf66", border: "1px solid #238636", borderRadius: 4, padding: "1px 6px" }}>Pro</span>
              : <span style={{ fontSize: 11, color: "#484f58", border: "1px solid #30363d", borderRadius: 4, padding: "1px 6px" }}>Free</span>
            }
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            {!isPro && (
              <>
                <span style={{ fontSize: 12, color: remaining <= 1 ? "#ff6b6b" : "#8b949e" }}>
                  残り <strong style={{ color: remaining <= 1 ? "#ff6b6b" : "#e6edf3" }}>{remaining}</strong>/{FREE_LIMIT} 回
                </span>
                <div style={{ width: 56, height: 4, background: "#21262d", borderRadius: 2 }}>
                  <div style={{ width: `${((remaining ?? 0) / FREE_LIMIT) * 100}%`, height: "100%", background: remaining <= 1 ? "#ff6b6b" : "#238636", borderRadius: 2, transition: "width 0.3s" }} />
                </div>
                <button onClick={handleUpgrade} style={{ background: "#1f4a8a", color: "#58a6ff", border: "1px solid #388bfd44", borderRadius: 6, padding: "4px 12px", fontSize: 12, cursor: "pointer", fontWeight: 600 }}>
                  Pro ¥1,980/月
                </button>
              </>
            )}
            {isPro && <span style={{ fontSize: 12, color: "#51cf66" }}>✓ 無制限</span>}
          </div>
        </div>

        {/* Tabs */}
        <div style={{ borderBottom: "1px solid #21262d", padding: "0 24px", display: "flex" }}>
          {[
            { id: "editor", label: "エディタ" },
            { id: "history", label: `履歴${history.length > 0 ? ` (${history.length})` : ""}` },
            { id: "report", label: "レポート" },
          ].map(t => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              style={{ background: "none", border: "none", borderBottom: `2px solid ${tab === t.id ? "#388bfd" : "transparent"}`, color: tab === t.id ? "#58a6ff" : "#8b949e", padding: "12px 16px", fontSize: 13, cursor: "pointer", fontWeight: tab === t.id ? 700 : 400, transition: "all 0.15s" }}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div style={{ maxWidth: 800, margin: "0 auto", padding: "28px 20px" }}>

          {tab === "history" && (
            <HistoryView
              history={history}
              onClear={() => { setHistory([]); localStorage.removeItem(HISTORY_KEY); }}
            />
          )}

          {tab === "report" && <ReportView history={history} />}

          {tab === "editor" && (
            <>
              <WarningBanner remaining={remaining} onUpgrade={() => setHardStop(true)} />
              {serverOffline && (
                <div style={{ background: "#2d1515", border: "1px solid #ff6b6b44", borderRadius: 8, padding: "10px 16px", marginBottom: 16, fontSize: 13, color: "#ff6b6b", display: "flex", alignItems: "center", gap: 8 }}>
                  <span>⚠️</span>
                  <span>サーバーに接続できません。起動しているか確認してください（<code style={{ fontSize: 11 }}>npm start</code>）</span>
                </div>
              )}
              {error && <ErrorBox message={error} onRetry={() => setError(null)} />}

              {/* Input */}
              <div style={{ marginBottom: 16 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                  <label style={{ fontSize: 11, fontWeight: 700, color: "#8b949e", letterSpacing: 1, textTransform: "uppercase" }}>入力テキスト</label>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <button
                      onClick={handleTryExample}
                      style={{ background: "#1f4a8a22", color: "#58a6ff", border: "1px solid #388bfd44", borderRadius: 4, padding: "2px 10px", fontSize: 11, cursor: "pointer" }}
                    >
                      実例で試す ▶
                    </button>
                    <span style={{ fontSize: 11, color: input.length > 1800 ? "#ff6b6b" : "#484f58" }}>{input.length} / 2,000文字</span>
                  </div>
                </div>
                <textarea
                  value={input}
                  onChange={e => setText(e.target.value)}
                  maxLength={2000}
                  placeholder="ここに文章を入力してください（日本語・中国語・英語に対応）&#10;&#10;例：「報告します。問題が発生しました。対応が必要です。」&#10;&#10;テキストをドラッグ選択すると部分処理できます。"
                  style={{ width: "100%", minHeight: 130, background: "#161b22", border: "1px solid #30363d", borderRadius: 8, color: "#e6edf3", fontSize: 14, padding: "12px 14px", resize: "vertical", outline: "none", fontFamily: "inherit", lineHeight: 1.8, boxSizing: "border-box" }}
                  onFocus={e => e.target.style.borderColor = "#388bfd"}
                  onBlur={e => e.target.style.borderColor = "#30363d"}
                  onMouseUp={handleTextareaMouseUp}
                />
              </div>

              {/* Language selector */}
              <div style={{ marginBottom: 16 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: "#8b949e", letterSpacing: 1, textTransform: "uppercase", marginBottom: 8 }}>翻訳先の言語</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 8 }}>
                  {LANGUAGES.map(l => (
                    <button
                      key={l.value}
                      onClick={() => setLangInput(l.value)}
                      style={{ background: langInput === l.value ? "#1f4a8a" : "#161b22", color: langInput === l.value ? "#58a6ff" : "#8b949e", border: `1px solid ${langInput === l.value ? "#388bfd" : "#30363d"}`, borderRadius: 6, padding: "5px 12px", fontSize: 12, cursor: "pointer", fontWeight: langInput === l.value ? 700 : 400 }}
                    >
                      {l.label}
                    </button>
                  ))}
                </div>
                <input
                  value={langInput}
                  onChange={e => setLangInput(e.target.value)}
                  placeholder="または直接入力（例：アラビア語、ベトナム語、スワヒリ語…）"
                  style={{ width: "100%", background: "#161b22", border: "1px solid #30363d", borderRadius: 8, color: "#e6edf3", fontSize: 13, padding: "8px 12px", outline: "none", boxSizing: "border-box", fontFamily: "inherit" }}
                  onFocus={e => e.target.style.borderColor = "#388bfd"}
                  onBlur={e => e.target.style.borderColor = "#30363d"}
                />
              </div>

              {/* Run button */}
              <button
                onClick={handleRun}
                disabled={loading || !input.trim()}
                style={{ width: "100%", padding: "13px", background: loading ? "#1f4a8a" : !input.trim() ? "#21262d" : "#238636", color: !input.trim() ? "#484f58" : "#fff", border: "none", borderRadius: 8, fontSize: 15, fontWeight: 700, cursor: loading || !input.trim() ? "default" : "pointer", marginBottom: 24, display: "flex", alignItems: "center", justifyContent: "center" }}
              >
                {loading ? <><Spinner />処理中...</> : "論理整理 → 翻訳を実行　▶"}
              </button>

              {loading && <LoadingCard />}

              {/* STEP 1 Result */}
              {!loading && step1Result && (
                <div style={{ marginBottom: 20 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: "#8b949e", letterSpacing: 1 }}>STEP 1 — 論理整理</span>
                    <div style={{ flex: 1, height: 1, background: "#21262d" }} />
                    {step1Result.token_before > 0 && (
                      <span style={{ fontSize: 11, color: "#484f58" }}>
                        {step1Result.token_before}字 → {step1Result.token_after}字
                        {step1Result.token_before > step1Result.token_after && (
                          <span style={{ color: "#51cf66", marginLeft: 4 }}>(-{step1Result.token_before - step1Result.token_after})</span>
                        )}
                      </span>
                    )}
                  </div>
                  {step1Result.detected_patterns?.length > 0 ? (
                    <div style={{ marginBottom: 10 }}>
                      {step1Result.detected_patterns.map((p, i) => (
                        <div key={i} style={{ background: "#161b22", border: "1px solid #30363d", borderRadius: 6, padding: "10px 14px", marginBottom: 6 }}>
                          <PatternBadge name={p.pattern} />
                          <div style={{ fontSize: 12, color: "#ff6b6b", marginTop: 4 }}>「{p.location}」</div>
                          <div style={{ fontSize: 12, color: "#6e7681", marginTop: 2 }}>{p.reason}</div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div style={{ fontSize: 13, color: "#51cf66", marginBottom: 10 }}>✓ 論理崩れは検出されませんでした</div>
                  )}
                  <div style={{ background: "#0d1117", border: "1px solid #21262d", borderRadius: 6, overflow: "hidden" }}>
                    <div style={{ background: "#161b22", borderBottom: "1px solid #21262d", padding: "6px 12px", fontSize: 11, color: "#484f58", fontFamily: "monospace", display: "flex", gap: 16 }}>
                      <span>diff</span>
                      <span style={{ color: "#ff6b6b" }}>－ 修正前</span>
                      <span style={{ color: "#51cf66" }}>＋ 修正後</span>
                    </div>
                    {(step1Result.diff || []).map((line, i) => <DiffLine key={i} type={line.type} text={line.text} />)}
                  </div>
                </div>
              )}

              {/* STEP 2 Result */}
              {!loading && step2Result && (
                <div style={{ marginBottom: 20 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: "#8b949e", letterSpacing: 1 }}>STEP 2 — 翻訳（{langInput}）</span>
                    <div style={{ flex: 1, height: 1, background: "#21262d" }} />
                  </div>
                  <div style={{ position: "relative", background: "#161b22", border: "1px solid #238636", borderRadius: 8, padding: "16px 16px 48px" }}>
                    <div style={{ fontSize: 14, lineHeight: 1.8, color: "#e6edf3", whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                      {step2Result}
                    </div>
                    <div style={{ position: "absolute", bottom: 12, right: 12, display: "flex", gap: 8 }}>
                      <button
                        onClick={handleShare}
                        style={{ background: "#1c2128", color: "#8b949e", border: "1px solid #30363d", borderRadius: 6, padding: "5px 12px", fontSize: 12, cursor: "pointer" }}
                        title="X(Twitter)でシェア"
                      >
                        𝕏 シェア
                      </button>
                      <button
                        onClick={handleCopy}
                        style={{ background: copied ? "#1a4731" : "#21262d", color: copied ? "#51cf66" : "#8b949e", border: `1px solid ${copied ? "#238636" : "#30363d"}`, borderRadius: 6, padding: "5px 14px", fontSize: 12, cursor: "pointer", fontWeight: 600 }}
                      >
                        {copied ? "✓ コピー済み" : "コピー"}
                      </button>
                    </div>
                  </div>

                  {/* Supplement */}
                  <div style={{ marginTop: 12, background: "#161b22", border: "1px solid #30363d", borderRadius: 8, padding: "12px" }}>
                    <div style={{ fontSize: 11, color: "#8b949e", marginBottom: 8 }}>補足入力 — コンテキストを追加して再翻訳</div>
                    <div style={{ display: "flex", gap: 8 }}>
                      <input
                        value={supplement}
                        onChange={e => setSupplement(e.target.value)}
                        placeholder="例：Aさんへの謝罪メールです。丁寧なビジネストーンで。"
                        style={{ flex: 1, background: "#0d1117", border: "1px solid #30363d", borderRadius: 6, color: "#e6edf3", fontSize: 13, padding: "8px 12px", outline: "none", fontFamily: "inherit" }}
                        onFocus={e => e.target.style.borderColor = "#388bfd"}
                        onBlur={e => e.target.style.borderColor = "#30363d"}
                        onKeyDown={e => { if (e.key === "Enter" && supplement.trim()) handleSupplement(); }}
                      />
                      <button
                        onClick={handleSupplement}
                        disabled={supplementLoading || !supplement.trim()}
                        style={{ background: supplementLoading || !supplement.trim() ? "#21262d" : "#1f4a8a", color: !supplement.trim() ? "#484f58" : "#58a6ff", border: "1px solid #30363d", borderRadius: 6, padding: "8px 16px", fontSize: 13, cursor: supplementLoading || !supplement.trim() ? "default" : "pointer", fontWeight: 600, whiteSpace: "nowrap", display: "flex", alignItems: "center" }}
                      >
                        {supplementLoading ? <><Spinner />再翻訳中</> : "補足して再翻訳"}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}
