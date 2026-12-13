export type Market = "aden" | "sanaa";
export type Price = { buy: number; sell: number; change: number | null; updatedAt: string; estimated?: boolean };
export type GoldItem = Price & { code: string; name: string; ticker: string };
export type Snapshot = { prices: Record<Market, Record<string, Price>>; gold: Record<Market, GoldItem[]>; syncedAt: string };

const API = "https://ye-rial.com/api/v1/current/";
// أسعار العملات العالمية مقابل الدولار (لحساب العملات التي لا يوفرها المصدر اليمني)
const FX = "https://open.er-api.com/v6/latest/USD";
const KEY = "flousy-rates-v1";

async function getJson(url: string) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export function loadSnapshot(): Snapshot | null {
  try { return JSON.parse(localStorage.getItem(KEY) ?? "null"); } catch { return null; }
}

const valid = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n > 0;
const diff = (now: number, old?: Price) =>
  !old ? null : now === old.buy ? old.change : ((now - old.buy) / old.buy) * 100;

export async function fetchSnapshot(codes: string[]): Promise<Snapshot> {
  const [main, fx] = await Promise.all([getJson(API), getJson(FX).catch(() => null)]);
  if (main?.status !== "success") throw new Error("bad response");
  const old = loadSnapshot();
  const snap: Snapshot = { prices: { aden: {}, sanaa: {} }, gold: { aden: [], sanaa: [] }, syncedAt: main.last_sync ?? "" };

  for (const market of ["aden", "sanaa"] as const) {
    const items: Record<string, any> = main.data?.[market]?.items ?? {};
    const prices = snap.prices[market];
    for (const [key, item] of Object.entries(items)) {
      if (!valid(item.buy) || !valid(item.sell)) continue;
      const code = item.type === "gold" ? key : key.toUpperCase();
      const prev = item.type === "gold" ? old?.gold[market].find((g) => g.code === key) : old?.prices[market][code];
      const price = { buy: item.buy, sell: item.sell, change: diff(item.buy, prev), updatedAt: item.updated_at ?? "" };
      if (item.type === "gold") snap.gold[market].push({ ...price, code, name: item.name, ticker: item.ticker });
      else prices[code] = price;
    }
    const usd = prices.USD;
    for (const code of codes) {
      if (prices[code] || !usd) continue;
      const perUsd = fx?.rates?.[code];
      if (valid(perUsd)) {
        prices[code] = { buy: usd.buy / perUsd, sell: usd.sell / perUsd, change: null, updatedAt: usd.updatedAt, estimated: true };
      } else if (old?.prices[market][code]) prices[code] = old.prices[market][code];
    }
  }
  if (!snap.prices.aden.USD && !snap.prices.sanaa.USD) throw new Error("no rates");
  try { localStorage.setItem(KEY, JSON.stringify(snap)); } catch { /* التخزين غير متاح */ }
  return snap;
}

/** حاسبة آمنة: + − × ÷ بأولوية الضرب والقسمة */
export function calculate(expr: string): number | null {
  if (!/^-?\d*\.?\d+([+\-×÷]\d*\.?\d+)*$/.test(expr)) return null;
  const terms = expr.replace(/(?<=\d)-/g, "+-").split("+");
  const total = terms.reduce((sum, term) => {
    const parts = term.split(/([×÷])/);
    let v = Number(parts[0]);
    for (let i = 1; i < parts.length; i += 2) v = parts[i] === "×" ? v * Number(parts[i + 1]) : v / Number(parts[i + 1]);
    return sum + v;
  }, 0);
  return Number.isFinite(total) ? Math.round(total * 1e8) / 1e8 : null;
}
