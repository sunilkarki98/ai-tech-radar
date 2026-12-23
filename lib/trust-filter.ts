/**
 * Trust filter: exclude grey-market account/subscription resale listings
 * (shops selling or sharing ChatGPT Plus / Claude / Gemini / etc. accounts,
 * "card shops", shared-account rentals) from discovery surfaces.
 *
 * A listing is excluded only when it shows resale intent, not merely because
 * it mentions a model or product name. Legitimate tools that integrate with,
 * manage, compare official pricing for, or track a user's own subscription
 * must pass. Signals are phrase- and pattern-based so the decision can be
 * explained and unit-tested.
 *
 * Trust Pack 2 adds combination patterns for listings that avoid the
 * classic phrases: a named AI plan/account together with a price AND an
 * off-platform contact channel (Telegram/WhatsApp/WeChat handle), or a
 * shop-like URL selling named plans. Each combination needs all of its
 * parts, so a Telegram bot, a pricing page, or a contact link alone
 * never excludes a legitimate tool.
 */

export interface TrustFilterCandidate {
  title?: string | null;
  name?: string | null;
  description?: string | null;
  url?: string | null;
  homepage?: string | null;
  topics?: readonly string[] | null;
  tags?: readonly string[] | null;
}

const BRAND_PATTERN =
  "(?:chatgpt|openai|claude|anthropic|gemini|grok|cursor|perplexity|midjourney|github copilot|copilot|codex|veo|sora|kling|runway|elevenlabs|notion ai)";
const PLAN_PATTERN = "(?:plus|pro|max|premium|team|business|advanced|ultra)?";
const ACCOUNT_PATTERN = "(?:accounts?|subscriptions?|memberships?|seats?|plans?)";

/** Strong standalone resale phrases, including common Chinese card-shop terms. */
const STRONG_PHRASES: readonly RegExp[] = [
  // Chinese grey-market vocabulary: card-shop networks, card-issuing shops,
  // subscription cards, account selling/sharing/rental, proxy top-ups.
  /卡网|发卡站|发卡平台|订阅卡|账号出售|出售账号|卖账号|共享账号|账号共享|合租账号|账号合租|代充(?:值)?(?:chatgpt|claude|gemini|plus|会员)?/,
  /\baccount (?:shop|store|marketplace|seller|reseller)s?\b/,
  /\bsubscription (?:shop|store|marketplace|reseller)s?\b/,
  /\bshared[- ]account (?:service|platform|shop|store|rental)s?\b/,
  /\baccount[- ]sharing (?:service|platform|shop|store)s?\b/,
  /\b(?:buy|sell|selling|resell|reselling) (?:cheap )?(?:ai )?(?:accounts?|subscriptions?)\b/,
];

/**
 * Resale intent next to a named AI product/plan/account, in either order.
 * Requires a commerce verb/noun (buy, sell, shop, cheap, shared, rental,
 * in stock, lowest price, ...) so plain mentions do not match.
 */
const BRAND_RESALE_PATTERNS: readonly RegExp[] = [
  // Commerce verb before the brand requires a plan/account token after it,
  // so discussing e.g. "reselling Claude tokens" (inference economics) or
  // "buy Claude API credits" style mentions do not match on brand alone.
  new RegExp(
    `\\b(?:buy|sell|selling|sold|shop|store|marketplace|resell|reselling|cheap|discount(?:ed)?|wholesale)\\b[^.]{0,60}?\\b${BRAND_PATTERN}\\b\\s*(?:${PLAN_PATTERN}\\s*${ACCOUNT_PATTERN}|plus|pro|max|premium|team|business|advanced|ultra)\\b`,
    "i",
  ),
  new RegExp(
    `\\b${BRAND_PATTERN}\\b\\s*${PLAN_PATTERN}\\s*${ACCOUNT_PATTERN}\\b[^.]{0,60}?\\b(?:for sale|on sale|buy|sell|selling|shop|store|cheap|discount|shared|sharing|rental|rent|in stock|lowest price|best price|price comparison|比价|有货|最低价)\\b`,
    "i",
  ),
  new RegExp(
    `\\b${BRAND_PATTERN}\\b\\s*${PLAN_PATTERN}\\s*${ACCOUNT_PATTERN}\\b[^.]{0,40}?\\b(?:shared|sharing|split(?:ting)? (?:the )?cost)\\b`,
    "i",
  ),
];

/**
 * Aggregator pattern (the lowb-style case): price comparison across resale
 * shops for AI subscriptions. Requires shop/stock/price-hunting context on
 * top of subscription + comparison, so official-pricing comparisons pass.
 */
const SHOP_CONTEXT_PATTERN =
  /卡网|发卡|小店|自助(?:小店|下单)|有货|最低价|\b(?:shops?|stores?|sellers?|in stock|lowest price|cheapest)\b/i;
const SUBSCRIPTION_COMPARISON_PATTERN =
  /(?:订阅|subscriptions?)[^.]{0,40}?(?:比价|price comparison|compare prices|price tracker)|(?:比价|price comparison)[^.]{0,40}?(?:订阅|subscriptions?)/i;

/**
 * Combination patterns (Trust Pack 2). A resale listing that dodges the
 * phrases above still usually shows three things together: a named AI
 * plan/account, a price, and a way to contact the seller off-platform.
 * Requiring all three keeps legitimate near-misses safe: a Telegram bot
 * for Claude (no price for an account), an official-pricing comparison
 * (no seller contact), a support WhatsApp number (no plan for sale).
 */
const NAMED_PLAN_PATTERN = new RegExp(
  `\\b${BRAND_PATTERN}\\b\\s*(?:plus|pro|max|premium|team|business|advanced|ultra)\\b|\\b${BRAND_PATTERN}\\b\\s*${ACCOUNT_PATTERN}\\b|\\b(?:premium|plus|pro) (?:accounts?|subscriptions?|memberships?)\\b`,
  "i",
);
const PRICE_PATTERN =
  /(?:[$€£¥₹]\s?\d|\d+\s?(?:usd|usdt|dollars?|元|块|rs\.?|npr)\b|\b(?:only|just|from|starting at)\s+[$€£¥₹]?\d|\b\d+\s?\/\s?(?:month|mo|yr|year)\b|\bprice\s*[:：]?\s*[$€£¥₹]?\d)/i;
/** Seller contact: messaging handle/link, not a generic mention. */
const SELLER_CONTACT_PATTERN =
  /(?:t\.me\/|telegram\s*(?:[:：]|@|id\b|group|channel)|whatsapp\s*(?:[:：]|\+?\d|number|chat)|wa\.me\/|wechat\s*(?:[:：]|id\b)|微信\s*[:：]|discord\s*(?:[:：]|@|gg\/)|(?:dm|message|contact|order|buy)\s+(?:me|us|now)?\s*(?:on|via|through)?\s*(?:telegram|whatsapp|wechat|discord)\b)/i;
/** Shop-like URL/host tokens combined with a named plan in the text. */
const SHOP_URL_PATTERN =
  /(?:^|[/._-])(?:shop|store|market|card|acc|account|sell|cheap|discount|topup|top-up|recharge)(?:[/._-]|$)/i;

function candidateText(candidate: TrustFilterCandidate): string {
  const parts = [
    candidate.title,
    candidate.name,
    candidate.description,
    candidate.url,
    candidate.homepage,
    ...(candidate.topics ?? []),
    ...(candidate.tags ?? []),
  ];
  return parts
    .filter((part): part is string => typeof part === "string" && part.trim().length > 0)
    .join(" \n ")
    .toLowerCase();
}

/** Returns the resale signals found, for explainability and tests. */
export function accountResaleSignals(candidate: TrustFilterCandidate): string[] {
  const text = candidateText(candidate);
  if (!text) return [];
  const signals: string[] = [];

  for (const pattern of STRONG_PHRASES) {
    const match = text.match(pattern);
    if (match) signals.push(`resale phrase: ${match[0]}`);
  }
  for (const pattern of BRAND_RESALE_PATTERNS) {
    const match = text.match(pattern);
    if (match) signals.push(`brand resale intent: ${match[0].slice(0, 80)}`);
  }
  if (SUBSCRIPTION_COMPARISON_PATTERN.test(text) && SHOP_CONTEXT_PATTERN.test(text)) {
    signals.push("subscription shop price comparison");
  }
  if (
    NAMED_PLAN_PATTERN.test(text) &&
    PRICE_PATTERN.test(text) &&
    SELLER_CONTACT_PATTERN.test(text)
  ) {
    signals.push("named plan + price + seller contact");
  }
  const urlText = [candidate.url, candidate.homepage]
    .filter((part): part is string => typeof part === "string")
    .join(" ")
    .toLowerCase();
  if (
    urlText &&
    SHOP_URL_PATTERN.test(urlText) &&
    NAMED_PLAN_PATTERN.test(text) &&
    (PRICE_PATTERN.test(text) || SELLER_CONTACT_PATTERN.test(text))
  ) {
    signals.push("shop-like URL selling a named plan");
  }
  return signals;
}

export function isAccountResaleListing(candidate: TrustFilterCandidate): boolean {
  return accountResaleSignals(candidate).length > 0;
}
