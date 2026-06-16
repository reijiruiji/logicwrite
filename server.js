import "dotenv/config";
import express from "express";
import Anthropic from "@anthropic-ai/sdk";
import Stripe from "stripe";
import rateLimit from "express-rate-limit";
import { randomUUID } from "crypto";
import { readFileSync, writeFileSync, existsSync } from "fs";

// ── Startup validation ────────────────────────────────────────────────────────

const apiKey = process.env.ANTHROPIC_API_KEY ?? "";
if (!apiKey || apiKey === "YOUR_ANTHROPIC_API_KEY_HERE" || !/^[\x00-\xff]+$/.test(apiKey)) {
  console.error("\n❌ ANTHROPIC_API_KEY が正しく設定されていません。");
  console.error("   .env ファイルを開いて実際のAPIキーを設定してください。");
  console.error("   取得先: https://console.anthropic.com/settings/keys\n");
  process.exit(1);
}

const app = express();
const anthropic = new Anthropic({ apiKey });
const stripe = process.env.STRIPE_SECRET_KEY && process.env.STRIPE_SECRET_KEY !== "YOUR_STRIPE_SECRET_KEY_HERE"
  ? new Stripe(process.env.STRIPE_SECRET_KEY)
  : null;

// ── Persistence (JSON files, swap for DB in production) ──────────────────────

const PLANS_FILE   = "./plans.json";
const USAGE_FILE   = "./usage.json";
const EMAILS_FILE  = "./emails.json";
const BONUSES_FILE = "./bonuses.json";

function load(file, def) {
  if (!existsSync(file)) return def;
  try { return JSON.parse(readFileSync(file, "utf8")); } catch { return def; }
}
function save(file, data) {
  writeFileSync(file, JSON.stringify(data, null, 2));
}

const plans   = load(PLANS_FILE, {});   // { planToken: { active, customerId, subscriptionId, expiresAt } }
const usage   = load(USAGE_FILE, {});   // { sessionId: count }
const emails  = load(EMAILS_FILE, {});  // { email: { sessionId, registeredAt } }
const bonuses = load(BONUSES_FILE, {}); // { sessionId: bonusCount }

// ── Constants ────────────────────────────────────────────────────────────────

const FREE_LIMIT = 5;
const PRICE_JPY = 1980;
const MODEL = "claude-haiku-4-5-20251001";

const LOGIC_SYSTEM = `あなたは論理構造の専門家です。入力テキストを文ごとに分解し、論理崩れを検出して修正してください。
必ずJSON形式のみで返してください。マークダウン・バッククォート・説明文は一切不要です。

JSONスキーマ（厳守）:
{
  "detected_patterns": [
    {"pattern": "パターン名", "location": "該当する原文の一部を引用", "reason": "なぜ問題か1行で"}
  ],
  "diff": [
    {"type": "del", "text": "修正前の文"},
    {"type": "add", "text": "修正後の文"}
  ],
  "token_before": 入力文字数（整数）,
  "token_after": 修正後文字数（整数）
}

ルール:
- diffは「del→add」のペアで。変更がない行は{"type":"ctx","text":"その行"}
- 検出対象（8種）: 主語省略・述語曖昧・根拠なし・接続詞欠如・主題のみ・感情語・冗長・受動態逃避
- 日本語の自然な省略（会話体・文脈明確）は検出しない
- 論理崩れがなければdetected_patternsは[]、diffはctxのみ
- token_before/afterは文字数で計算`;

// ── Helpers ──────────────────────────────────────────────────────────────────

function isPlanActive(planToken) {
  if (!planToken || !plans[planToken]) return false;
  const p = plans[planToken];
  if (!p.active) return false;
  if (p.expiresAt && new Date(p.expiresAt) < new Date()) return false;
  return true;
}

function getRemainingFree(sessionId) {
  const bonus = bonuses[sessionId] || 0;
  return Math.max(0, FREE_LIMIT + bonus - (usage[sessionId] || 0));
}

// ── Middleware ───────────────────────────────────────────────────────────────

// Stripe webhook needs raw body — register before express.json()
app.post("/api/webhook", express.raw({ type: "application/json" }), handleWebhook);

app.use(express.json());

app.use((req, res, next) => {
  const origin = process.env.FRONTEND_URL || "*";
  res.header("Access-Control-Allow-Origin", origin);
  res.header("Access-Control-Allow-Headers", "Content-Type, X-Session-Id, X-Plan-Token");
  res.header("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  if (req.method === "OPTIONS") return res.sendStatus(200);
  next();
});

const limiter = rateLimit({
  windowMs: 60_000,
  max: 30,
  message: { error: "リクエストが多すぎます。少し待ってからお試しください。" },
});
app.use("/api/", limiter);

// ── Routes ───────────────────────────────────────────────────────────────────

// GET /api/health
app.get("/api/health", (_req, res) => res.json({ ok: true }));

// POST /api/register-email — email capture gate: grant bonus uses, save lead
app.post("/api/register-email", (req, res) => {
  const { email } = req.body;
  const sessionId = req.headers["x-session-id"];

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: "有効なメールアドレスを入力してください。" });
  }
  if (!sessionId) return res.status(400).json({ error: "X-Session-Id が必要です。" });

  const EMAIL_BONUS = 3;

  // One bonus per email address (prevent re-use of different sessions with same email)
  if (emails[email]) {
    return res.status(409).json({ error: "このメールアドレスはすでに使用されています。" });
  }

  bonuses[sessionId] = (bonuses[sessionId] || 0) + EMAIL_BONUS;
  emails[email] = { sessionId, registeredAt: new Date().toISOString() };

  save(BONUSES_FILE, bonuses);
  save(EMAILS_FILE, emails);

  res.json({ bonus: EMAIL_BONUS, remaining: getRemainingFree(sessionId) });
});

// GET /api/usage — remaining free uses or pro status
app.get("/api/usage", (req, res) => {
  const sessionId = req.headers["x-session-id"];
  const planToken = req.headers["x-plan-token"];
  if (isPlanActive(planToken)) return res.json({ plan: "pro", remaining: null });
  res.json({ plan: "free", remaining: getRemainingFree(sessionId) });
});

// POST /api/run — full pipeline: logic + translate (1 credit per call)
app.post("/api/run", async (req, res) => {
  const { input, targetLang, supplement } = req.body;
  const sessionId = req.headers["x-session-id"];
  const planToken = req.headers["x-plan-token"];

  if (!input?.trim() || !targetLang?.trim()) {
    return res.status(400).json({ error: "input と targetLang が必要です。" });
  }
  if (input.length > 2000) {
    return res.status(400).json({ error: "入力は2,000文字以内にしてください。" });
  }
  if (supplement && supplement.length > 500) {
    return res.status(400).json({ error: "補足入力は500文字以内にしてください。" });
  }

  const pro = isPlanActive(planToken);

  if (!pro) {
    if (!sessionId) return res.status(400).json({ error: "X-Session-Id ヘッダーが必要です。" });
    // Increment atomically before any await to prevent race condition
    const newCount = (usage[sessionId] || 0) + 1;
    if (newCount > FREE_LIMIT) {
      return res.status(402).json({ error: "free_limit_reached", remaining: 0 });
    }
    usage[sessionId] = newCount;
    save(USAGE_FILE, usage);
  }

  try {
    // STEP 1: logic
    const s1msg = await anthropic.messages.create({
      model: MODEL,
      max_tokens: 1024,
      system: LOGIC_SYSTEM,
      messages: [{ role: "user", content: input }],
    });
    const s1Raw = s1msg.content[0]?.text ?? "";

    let step1;
    try {
      const clean = s1Raw.replace(/^```[a-z]*\n?/m, "").replace(/```\s*$/m, "").trim();
      step1 = JSON.parse(clean);
      step1.after_lines = (step1.diff || [])
        .filter(d => d.type === "add" || d.type === "ctx")
        .map(d => d.text);
      if (!step1.after_lines.length) step1.after_lines = [input];
    } catch {
      step1 = {
        detected_patterns: [],
        diff: [{ type: "ctx", text: input }],
        after_lines: [input],
        token_before: input.length,
        token_after: input.length,
      };
    }

    // STEP 2: translate
    const correctedText = step1.after_lines.join("\n");
    const translateSystem = `あなたは多言語翻訳の専門家です。入力テキストを${targetLang}に翻訳してください。意味が判断できない場合のみ「どういう意味ですか？」と原言語で質問を返してください。翻訳文のみを返し、説明は不要です。${supplement ? `\n\n補足情報: ${supplement}` : ""}`;

    const s2msg = await anthropic.messages.create({
      model: MODEL,
      max_tokens: 1024,
      system: translateSystem,
      messages: [{ role: "user", content: correctedText }],
    });
    const translation = (s2msg.content[0]?.text ?? "").trim();

    const remaining = pro ? null : getRemainingFree(sessionId);
    res.json({ step1, translation, remaining });

  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message || "サーバーエラーが発生しました。" });
  }
});

// POST /api/retranslate — re-run only STEP 2 with new supplement (does NOT cost a credit)
app.post("/api/retranslate", async (req, res) => {
  const { correctedText, targetLang, supplement } = req.body;
  const planToken = req.headers["x-plan-token"];
  const sessionId = req.headers["x-session-id"];

  if (!correctedText?.trim() || !targetLang?.trim()) {
    return res.status(400).json({ error: "correctedText と targetLang が必要です。" });
  }
  if (correctedText.length > 2000) {
    return res.status(400).json({ error: "テキストは2,000文字以内にしてください。" });
  }
  if (supplement && supplement.length > 500) {
    return res.status(400).json({ error: "補足入力は500文字以内にしてください。" });
  }

  const pro = isPlanActive(planToken);
  if (!pro && !sessionId) {
    return res.status(400).json({ error: "X-Session-Id ヘッダーが必要です。" });
  }

  try {
    const system = `あなたは多言語翻訳の専門家です。入力テキストを${targetLang}に翻訳してください。意味が判断できない場合のみ「どういう意味ですか？」と原言語で質問を返してください。翻訳文のみを返し、説明は不要です。${supplement ? `\n\n補足情報: ${supplement}` : ""}`;

    const msg = await anthropic.messages.create({
      model: MODEL,
      max_tokens: 1024,
      system,
      messages: [{ role: "user", content: correctedText }],
    });
    res.json({ translation: (msg.content[0]?.text ?? "").trim() });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message || "サーバーエラーが発生しました。" });
  }
});

// POST /api/create-checkout-session — Stripe subscription checkout
app.post("/api/create-checkout-session", async (req, res) => {
  if (!stripe) return res.status(503).json({ error: "Stripe は設定されていません。" });
  const { successUrl, cancelUrl } = req.body;
  try {
    const lineItem = process.env.STRIPE_PRICE_ID
      ? { price: process.env.STRIPE_PRICE_ID, quantity: 1 }
      : {
          price_data: {
            currency: "jpy",
            product_data: {
              name: "LogicWrite Pro",
              description: "論理整理＋翻訳 月額プラン（無制限）",
            },
            unit_amount: PRICE_JPY,
            recurring: { interval: "month" },
          },
          quantity: 1,
        };

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ["card"],
      line_items: [lineItem],
      mode: "subscription",
      success_url: successUrl,
      cancel_url: cancelUrl,
    });
    res.json({ url: session.url });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
});

// GET /api/verify-payment?session_id=xxx — called after Stripe redirect
app.get("/api/verify-payment", async (req, res) => {
  if (!stripe) return res.status(503).json({ error: "Stripe は設定されていません。" });
  const { session_id } = req.query;
  if (!session_id) return res.status(400).json({ error: "session_id が必要です。" });

  try {
    const session = await stripe.checkout.sessions.retrieve(session_id);
    if (session.status !== "complete") {
      return res.status(400).json({ error: "決済が完了していません。" });
    }

    // Idempotency: same session_id must not create duplicate plan tokens
    const existing = Object.entries(plans).find(([, p]) => p.stripeSessionId === session_id);
    if (existing) {
      return res.json({ planToken: existing[0], expiresAt: existing[1].expiresAt });
    }

    const planToken = randomUUID();
    const expiresAt = new Date();
    expiresAt.setMonth(expiresAt.getMonth() + 1);

    plans[planToken] = {
      active: true,
      customerId: session.customer,
      subscriptionId: session.subscription,
      stripeSessionId: session_id,
      expiresAt: expiresAt.toISOString(),
    };
    save(PLANS_FILE, plans);

    res.json({ planToken, expiresAt: expiresAt.toISOString() });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
});

// POST /api/webhook — Stripe events (subscription lifecycle)
async function handleWebhook(req, res) {
  if (!stripe) return res.status(503).json({ error: "Stripe は設定されていません。" });
  const sig = req.headers["stripe-signature"];
  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, sig, process.env.STRIPE_WEBHOOK_SECRET);
  } catch (e) {
    return res.status(400).send(`Webhook Error: ${e.message}`);
  }

  const sub = event.data?.object;

  if (event.type === "customer.subscription.deleted" || event.type === "customer.subscription.paused") {
    Object.entries(plans).forEach(([token, p]) => {
      if (p.subscriptionId === sub.id) plans[token].active = false;
    });
    save(PLANS_FILE, plans);
  }

  if (event.type === "customer.subscription.updated") {
    const isActive = sub.status === "active";
    Object.entries(plans).forEach(([token, p]) => {
      if (p.subscriptionId === sub.id) {
        plans[token].active = isActive;
        if (sub.current_period_end) {
          plans[token].expiresAt = new Date(sub.current_period_end * 1000).toISOString();
        }
      }
    });
    save(PLANS_FILE, plans);
  }

  res.json({ received: true });
}

// ── Start ─────────────────────────────────────────────────────────────────────

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`LogicWrite server :${PORT}`));
