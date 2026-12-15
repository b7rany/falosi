import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowDownUp,
  ArrowUp,
  Check,
  Clock3,
  Globe2,
  Gem,
  Home as HomeIcon,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  SlidersHorizontal,
  Wifi,
} from "lucide-react";

import { calculate, fetchSnapshot, loadSnapshot, type GoldItem, type Market, type Snapshot } from "@/lib/rates";
type Tab = "arab" | "world" | "convert" | "gold" | "settings";
type Currency = { code: string; name: string; flag: string; buy: number; sell: number; change: number | null; updatedAt: string; estimated?: boolean };
type Base = { code: string; name: string; flag: string };
type Prefs = { theme: "auto" | "light" | "dark"; market: Market; currency: string; decimals: number; auto: number };
const defaults: Prefs = { theme: "auto", market: "aden", currency: "USD", decimals: 2, auto: 5 };
const loadPrefs = (): Prefs => { try { return { ...defaults, ...JSON.parse(localStorage.getItem("flousy-prefs") ?? "{}") }; } catch { return defaults; } };

const marketMeta: Record<Market, { label: string; edition: string }> = {
  aden: { label: "عدن", edition: "الطبعة الجديدة" },
  sanaa: { label: "صنعاء", edition: "الطبعة القديمة" },
};

const arabCurrencies: Base[] = [
  { code: "SAR", name: "الريال السعودي", flag: "🇸🇦" },
  { code: "AED", name: "الدرهم الإماراتي", flag: "🇦🇪" },
  { code: "EGP", name: "الجنيه المصري", flag: "🇪🇬" },
  { code: "KWD", name: "الدينار الكويتي", flag: "🇰🇼" },
  { code: "OMR", name: "الريال العماني", flag: "🇴🇲" },
  { code: "QAR", name: "الريال القطري", flag: "🇶🇦" },
  { code: "BHD", name: "الدينار البحريني", flag: "🇧🇭" },
  { code: "JOD", name: "الدينار الأردني", flag: "🇯🇴" },
  { code: "MAD", name: "الدرهم المغربي", flag: "🇲🇦" },
  { code: "DZD", name: "الدينار الجزائري", flag: "🇩🇿" },
];
const worldCurrencies: Base[] = [
  { code: "USD", name: "الدولار الأمريكي", flag: "🇺🇸" },
  { code: "EUR", name: "اليورو", flag: "🇪🇺" },
  { code: "GBP", name: "الجنيه الإسترليني", flag: "🇬🇧" },
  { code: "TRY", name: "الليرة التركية", flag: "🇹🇷" },
  { code: "CNY", name: "اليوان الصيني", flag: "🇨🇳" },
  { code: "INR", name: "الروبية الهندية", flag: "🇮🇳" },
  { code: "JPY", name: "الين الياباني", flag: "🇯🇵" },
  { code: "CAD", name: "الدولار الكندي", flag: "🇨🇦" },
  { code: "AUD", name: "الدولار الأسترالي", flag: "🇦🇺" },
  { code: "CHF", name: "الفرنك السويسري", flag: "🇨🇭" },
  { code: "RUB", name: "الروبل الروسي", flag: "🇷🇺" },
];
const allCurrencies = [...arabCurrencies, ...worldCurrencies];
let decimals = 2;
const format = (n: number) => new Intl.NumberFormat("ar-YE", { maximumFractionDigits: n < 10 ? Math.max(decimals, 2) : decimals }).format(n);
const marketRate = (code: string, market: Market, side: "buy" | "sell", rates: Record<Market, Currency[]>) => rates[market].find((item) => item.code === code)?.[side] ?? 0;
function Change({ value }: { value: number | null }) {
  if (!value) return <div className="change"><span>—</span></div>;
  return <div className={`change ${value > 0 ? "up" : "down"}`}>{value > 0 ? <ArrowUp size={14} /> : <ArrowDown size={14} />}<span>{Math.abs(value).toFixed(2)}%</span></div>;
}

function RateCard({ item }: { item: Currency }) {
  return <div className="rate-card"><div className="currency-main"><span className="flag">{item.flag}</span><div><strong>{item.name}</strong><small>{item.code} / YER{item.estimated ? " · تقديري" : ""}</small></div></div><div className="rate-values"><div><small>شراء</small><b className="buy">{format(item.buy)}</b></div><div><small>بيع</small><b className="sell">{format(item.sell)}</b></div></div><Change value={item.change} /></div>;
}

function Header({ tab }: { tab: Tab }) {
  const labels: Record<Tab, string> = { arab: "العملات العربية", world: "العملات الأجنبية", convert: "تحويل العملات", gold: "أسعار الذهب", settings: "الإعدادات" };
  return (
    <header className="topbar app-header" dir="rtl">
      <div className="brand app-brand" dir="rtl">
        <div className="brand-mark" aria-label="شعار الجمهورية اليمنية">
          <img src="/yemen-emblem.png" alt="شعار الجمهورية اليمنية" />
        </div>
        <div className="brand-copy"><h1>فلوسي</h1><span>{labels[tab]}</span></div>
      </div>
    </header>
  );
}

function MarketBanner({ market, setMarket }: { market: Market; setMarket: (market: Market) => void }) {
  return <div className="market-switch"><div><button className={market === "aden" ? "active" : ""} onClick={() => setMarket("aden")}>عدن</button><button className={market === "sanaa" ? "active" : ""} onClick={() => setMarket("sanaa")}>صنعاء</button></div></div>;
}

function Rates({ type, market, setMarket, rates, lastSync, online, onRefresh }: { online: boolean; type: "arab" | "world"; market: Market; setMarket: (market: Market) => void; rates: Record<Market, Currency[]>; lastSync: string; onRefresh: () => void }) {
  const [query, setQuery] = useState(""); const [sortOpen, setSortOpen] = useState(false); const [sortBy, setSortBy] = useState<"newest" | "oldest" | "high" | "low" | "az" | "za">("newest");
  const items = rates[market].filter((i) => (type === "arab" ? arabCurrencies : worldCurrencies).some((base) => base.code === i.code) && (i.name.includes(query) || i.code.toLowerCase().includes(query.toLowerCase())));
  const displayedItems = [...items].sort((a, b) => sortBy === "az" ? a.name.localeCompare(b.name, "ar") : sortBy === "za" ? b.name.localeCompare(a.name, "ar") : sortBy === "high" ? b.buy - a.buy : sortBy === "low" ? a.buy - b.buy : sortBy === "oldest" ? a.updatedAt.localeCompare(b.updatedAt) : b.updatedAt.localeCompare(a.updatedAt));
  const marketInfo = marketMeta[market];
  return <><section className={`hero-card ${market}`}><div><h2>سعر الريال اليمني<br /><em>في سوق {marketInfo.label}</em></h2><p>{marketInfo.edition}</p></div></section><div className="update-row"><span><Clock3 size={14} /> آخر تحديث: {lastSync}</span><span className="source"><Wifi size={13} /> {online ? "متصل" : "غير متصل"}</span></div><div className="search-market-row"><div className="search-box search-box-with-refresh"><Search size={16} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث عن عملة..." /></div><MarketBanner market={market} setMarket={setMarket} /></div><div className="section-title"><div><h3>{type === "arab" ? "العملات العربية" : "العملات الأجنبية"}</h3><p>أسعار السوق مقابل الريال اليمني</p></div><div className="list-actions"><button className="list-refresh-button" type="button" onClick={onRefresh} aria-label="تحديث جميع الأسعار" title="تحديث جميع الأسعار"><RefreshCw size={17} /></button><div className="sort-wrap"><button className="sort-button" onClick={() => setSortOpen(!sortOpen)}><SlidersHorizontal size={15} /> فرز</button>{sortOpen && <div className="sort-menu"><div className="sort-menu-title">ترتيب العملات</div>{([['newest', 'آخر تحديث: الأحدث أولًا'], ['oldest', 'آخر تحديث: الأقدم أولًا'], ['high', 'السعر: الأعلى أولًا'], ['low', 'السعر: الأقل أولًا'], ['az', 'الاسم: أ - ي'], ['za', 'الاسم: ي - أ']] as const).map(([value, label]) => <button key={value} className={sortBy === value ? "chosen" : ""} onClick={() => { setSortBy(value); setSortOpen(false); }}>{label}{sortBy === value && <Check size={13} />}</button>)}</div>}</div><span className="count">{items.length} عملة</span></div></div><div className="rate-list">{displayedItems.map((item) => <RateCard key={item.code} item={item} />)}</div></>;
}

function Convert({ market, setMarket, rates }: { market: Market; setMarket: (market: Market) => void; rates: Record<Market, Currency[]> }) {
  const [amount, setAmount] = useState("100"); const [from, setFrom] = useState("YER"); const [to, setTo] = useState(() => loadPrefs().currency); const [side, setSide] = useState<"buy" | "sell">("buy");
  const unit = (code: string) => code === "YER" ? 1 : marketRate(code, market, side, rates);
  const numericAmount = Number(amount.replace(",", ".")) || 0; const missing = !unit(from) || !unit(to); const result = missing ? 0 : from === to ? numericAmount : from === "YER" ? numericAmount / unit(to) : to === "YER" ? numericAmount * unit(from) : (numericAmount * unit(from)) / unit(to);
  const options = [{ code: "YER", name: "الريال اليمني", flag: "﷼" }, ...allCurrencies.map((item) => ({ code: item.code, name: item.name, flag: item.flag }))];
  return <section className="tool-page"><div className="page-heading convert-heading"><div><span className="eyebrow">أداة تحويل كاملة</span><h2>حوّل من وإلى<br /><em>أي عملة</em></h2></div><MarketBanner market={market} setMarket={setMarket} /></div><div className="convert-card"><label>المبلغ</label><div className="amount-input"><input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /><span>المبلغ</span></div><div className="from-to-grid"><div><label>من</label><select value={from} onChange={(e) => setFrom(e.target.value)}>{options.map((item) => <option key={`from-${item.code}`} value={item.code}>{item.flag} {item.code}</option>)}</select></div><ArrowDownUp className="swap-mark" size={19} /><div><label>إلى</label><select value={to} onChange={(e) => setTo(e.target.value)}>{options.map((item) => <option key={`to-${item.code}`} value={item.code}>{item.flag} {item.code}</option>)}</select></div></div><div className="side-switch"><button className={side === "buy" ? "active" : ""} onClick={() => setSide("buy")}>سعر الشراء</button><button className={side === "sell" ? "active" : ""} onClick={() => setSide("sell")}>سعر البيع</button></div><div className="result-box"><span>النتيجة التقريبية</span><strong>{missing ? "—" : format(result)} <small>{to}</small></strong><p>{amount || 0} {from} ← {format(result)} {to}</p></div></div></section>;
}

function GoldPage({ market, setMarket, gold }: { market: Market; setMarket: (market: Market) => void; gold: Record<Market, GoldItem[]> }) {
  const items = gold[market];
  return <section className="tool-page"><div className="page-heading gold-heading"><div><span className="eyebrow"><Gem size={14} /> أسعار المعادن الثمينة</span><h2>ذهب</h2><p>سعر الشراء والبيع بالريال اليمني حسب السوق المختار.</p></div><MarketBanner market={market} setMarket={setMarket} /></div><div className="gold-intro"><Gem size={24} /><div><strong>أسعار الذهب في {marketMeta[market].label}</strong><small>{marketMeta[market].edition}</small></div></div><div className="gold-list">{items.length ? items.map((item) => <div className="rate-card gold-card" key={item.code}><div className="currency-main"><span className="flag gold-icon"><Gem size={17} /></span><div><strong>{item.name}</strong><small>{item.ticker} · {item.code}</small></div></div><div className="rate-values"><div><small>شراء</small><b className="buy">{format(item.buy)}</b></div><div><small>بيع</small><b className="sell">{format(item.sell)}</b></div></div><Change value={item.change} /></div>) : <div className="empty-state"><Gem size={24} /><strong>جاري تحميل أسعار الذهب</strong><span>اضغط تحديث إذا لم تظهر الأسعار.</span></div>}</div></section>;
}

function SettingsPage({ prefs, setPrefs, onClear }: { prefs: Prefs; setPrefs: (p: Prefs) => void; onClear: () => void }) {
  const row = (title: string, key: keyof Prefs, options: [string | number, string][]) => (
    <div className="setting-row"><div className="setting-icon"><Settings size={18} /></div><div><strong>{title}</strong></div>
      <select value={prefs[key]} onChange={(e) => setPrefs({ ...prefs, [key]: typeof prefs[key] === "number" ? Number(e.target.value) : e.target.value })}>
        {options.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
      </select></div>);
  return <section className="tool-page"><div className="page-heading"><h2>الإعدادات</h2></div>
    <div className="settings-group"><div className="settings-list">
      {row("المظهر", "theme", [["auto", "تلقائي"], ["light", "نهاري"], ["dark", "ليلي"]])}
      {row("العملة الافتراضية للتحويل", "currency", allCurrencies.map((c) => [c.code, c.code]))}
      {row("الخانات العشرية", "decimals", [[0, "0"], [2, "2"], [3, "3"]])}
      {row("التحديث التلقائي", "auto", [[0, "متوقف"], [1, "دقيقة"], [5, "5 دقائق"], [15, "15 دقيقة"]])}
    </div><button className="secret-contact" onClick={onClear}><strong>مسح الأسعار المحفوظة وإعادة التحميل</strong></button></div>
    <div className="about-card"><strong>إعداد وبرمجة:</strong><strong>طارق البحراني</strong><span>الإصدار V1.1.0</span></div></section>;
}

export default function Home() {
  const [prefs, setPrefs] = useState(loadPrefs);
  const [tab, setTab] = useState<Tab>("arab"); const [market, setMarket] = useState<Market>(prefs.market);
  const [snap, setSnap] = useState<Snapshot | null>(loadSnapshot);
  const [online, setOnline] = useState(false); const [toast, setToast] = useState("");
  const [systemDark, setSystemDark] = useState(() => window.matchMedia("(prefers-color-scheme: dark)").matches);
  const [showReleaseNotes, setShowReleaseNotes] = useState(false);
  const [showSplash, setShowSplash] = useState(true);
  const touchStartY = useRef<number | null>(null);
  const releaseVersion = "1.1.0";
  useEffect(() => {
    const timer = window.setTimeout(() => setShowSplash(false), 2000);
    return () => window.clearTimeout(timer);
  }, []);
  useEffect(() => {
    try {
      if (localStorage.getItem("flousy-seen-version") !== releaseVersion) setShowReleaseNotes(true);
    } catch { setShowReleaseNotes(true); }
  }, []);
  const dismissReleaseNotes = () => {
    try { localStorage.setItem("flousy-seen-version", releaseVersion); } catch { /* تجاهل */ }
    setShowReleaseNotes(false);
  };
  decimals = prefs.decimals;
  void calculate;
  const sync = async (manual = false) => {
    try { setSnap(await fetchSnapshot(allCurrencies.map((c) => c.code))); setOnline(true); if (manual) setToast("تم تحديث الأسعار"); }
    catch { setOnline(false); if (manual) setToast("تعذر التحديث"); }
    if (manual) window.setTimeout(() => setToast(""), 2000);
  };
  useEffect(() => {
    void sync();
    const back = () => { if (!document.hidden) void sync(); };
    document.addEventListener("visibilitychange", back);
    const timer = prefs.auto ? window.setInterval(back, prefs.auto * 60000) : 0;
    return () => { document.removeEventListener("visibilitychange", back); window.clearInterval(timer); };
  }, [prefs.auto]);
  useEffect(() => { try { localStorage.setItem("flousy-prefs", JSON.stringify(prefs)); } catch { /* تجاهل */ } }, [prefs]);
  useEffect(() => { const q = window.matchMedia("(prefers-color-scheme: dark)"); const on = () => setSystemDark(q.matches); q.addEventListener("change", on); return () => q.removeEventListener("change", on); }, []);
  const dark = prefs.theme === "dark" || (prefs.theme === "auto" && systemDark);
  const rates = useMemo(() => {
    const build = (m: Market) => allCurrencies.flatMap((c) => { const p = snap?.prices[m][c.code]; return p ? [{ ...c, ...p }] : []; });
    return { aden: build("aden"), sanaa: build("sanaa") };
  }, [snap]);
  const lastSync = snap?.syncedAt || "لا توجد بيانات بعد";
  const content = tab === "arab" || tab === "world" ? <Rates type={tab} market={market} setMarket={setMarket} rates={rates} lastSync={lastSync} online={online} onRefresh={() => void sync(true)} />
    : tab === "convert" ? <Convert market={market} setMarket={setMarket} rates={rates} />
    : tab === "gold" ? <GoldPage market={market} setMarket={setMarket} gold={snap?.gold ?? { aden: [], sanaa: [] }} />
    : <SettingsPage prefs={prefs} setPrefs={(p) => { setPrefs(p); setMarket(p.market); }} onClear={() => { try { localStorage.removeItem("flousy-rates-v1"); } catch { /* تجاهل */ } setSnap(null); void sync(true); }} />;
  const nav = [{ id: "arab", label: "العربية", icon: HomeIcon }, { id: "world", label: "الأجنبية", icon: Globe2 }, { id: "convert", label: "تحويل", icon: ArrowDownUp }, { id: "gold", label: "الذهب", icon: Gem }, { id: "settings", label: "الإعدادات", icon: Settings }];
  return (
    <div className={`app-shell ${dark ? "theme-dark" : "theme-light"}`} dir="rtl">
      <style>{`
        html, body, #root { width:100%; height:100%; min-height:0; margin:0; padding:0; overflow:hidden; overscroll-behavior:none; }
        .app-shell, .app-shell * { box-sizing:border-box; -webkit-font-smoothing:antialiased; }
        .app-shell { width:100%; height:100dvh; min-height:0; max-height:100dvh; padding:0 !important; margin:0; display:flex; flex-direction:column; overflow:hidden; }
        .app-shell .phone-frame { width:100%; max-width:none !important; height:100%; min-height:0; max-height:100%; flex:1 1 auto; margin:0 !important; border:0; border-radius:0 !important; display:flex; flex-direction:column; overflow:hidden; }
        .app-shell .topbar { position:relative !important; top:auto !important; z-index:30; flex:0 0 72px; min-height:72px; padding-top:max(10px, env(safe-area-inset-top, 0px)) !important; direction:rtl !important; flex-direction:row !important; justify-content:space-between !important; }
        .app-shell .app-brand { direction:rtl !important; flex-direction:row !important; align-items:center !important; }
        .app-shell .brand-copy { text-align:right; }
        .app-shell .brand-mark { order:0 !important; flex:0 0 44px; }
        .app-shell .refresh-button { order:1 !important; flex:0 0 44px; margin-inline-start:auto; }
        .app-shell main.content { flex:1 1 0; min-height:0; overflow-x:hidden !important; overflow-y:auto !important; -webkit-overflow-scrolling:touch; overscroll-behavior-y:contain; overscroll-behavior-x:none; touch-action:pan-y; }
        .app-shell nav.bottom-nav { position:relative !important; inset:auto !important; z-index:40; flex:0 0 calc(76px + env(safe-area-inset-bottom, 0px)); height:calc(76px + env(safe-area-inset-bottom, 0px)) !important; min-height:calc(76px + env(safe-area-inset-bottom, 0px)) !important; width:100% !important; max-width:none !important; margin:0 !important; padding:5px 4px max(7px, env(safe-area-inset-bottom, 0px)) !important; display:grid !important; grid-template-columns:repeat(5,minmax(0,1fr)) !important; gap:0 !important; border-radius:0 !important; }
        .app-shell nav.bottom-nav > button { width:100% !important; min-width:0 !important; max-width:none !important; min-height:64px !important; margin:0 !important; padding:5px 2px !important; display:flex !important; flex-direction:column !important; align-items:center !important; justify-content:center !important; gap:5px !important; }
        .app-shell nav.bottom-nav > button svg { width:23px !important; height:23px !important; flex:0 0 23px !important; display:block !important; }
        .app-shell .bottom-nav button span { display:block !important; font-size:.76rem !important; line-height:1.2 !important; white-space:nowrap; }
        .app-shell .brand-mark { width:44px; height:44px; overflow:hidden; background:#fff !important; border-radius:13px; box-shadow:none !important; }
        .app-shell .brand-mark img { width:100%; height:100%; object-fit:contain; display:block; }
        .app-shell .hero-card { min-height:148px; align-items:center; position:relative; isolation:isolate; background-position:center; background-size:cover; }
        .app-shell .hero-card > div:first-child { position:relative; z-index:2; max-width:78%; padding:6px 0; text-shadow:0 1px 3px rgba(0,0,0,.22); }
        .app-shell .hero-card .hero-coin { position:relative; z-index:2; background:rgba(0,80,48,.72); color:#fff; transform:none; }
        .app-shell .hero-card:before { content:""; position:absolute; inset:0; z-index:1; background:linear-gradient(270deg,rgba(8,43,29,.90) 0%,rgba(8,63,40,.58) 48%,rgba(5,56,36,.12) 100%); }
        .app-shell .hero-card.aden { background-image:url('/aden-city.jpg') !important; }
        .app-shell .hero-card.sanaa { background-image:url('/sanaa-city.jpg') !important; }
        .app-shell .hero-card h2 { font-size:clamp(16px,4vw,20px); }
        .app-shell h1, .app-shell h2, .app-shell h3, .app-shell strong, .app-shell b { font-weight:800; }
        .app-shell .search-box-with-refresh { gap:7px; min-height:42px; padding:4px 9px; }
        .app-shell .search-box-with-refresh > svg { width:15px; height:15px; flex:0 0 15px; }
        .app-shell .search-box-with-refresh input { min-width:0; font-size:12px; }
        .app-shell .list-refresh-button { width:30px; height:30px; flex:0 0 30px; display:grid; place-items:center; border:0; border-radius:9px; background:#e8f1e9; color:#55785d; }
        .app-shell .about-card { width:100%; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:5px; margin:24px 0 10px; padding:18px 10px; text-align:center; border-top:1px solid #e1e7e0; }
        .app-shell .about-card > strong:first-child { font-size:14px; color:inherit; }
        .app-shell .about-card > strong:nth-child(2) { font-size:19px; color:#55785d; }
        .app-shell .about-card > span { margin:2px 0 0; color:#89968b; font-size:13px; font-weight:700; }
        .app-shell .hero-card > div:first-child { max-width:100%; }
        .app-shell .hero-card h2 { margin-top:0; }
        .theme-dark .list-refresh-button { background:#39483d; color:#d5e0d6; }
        .theme-dark .about-card { border-color:#3d4940; }
        .app-splash-overlay { position:fixed; inset:0; z-index:200; display:flex; align-items:center; justify-content:center; overflow:hidden; background:#fff; }
        .app-splash-overlay img { display:block; width:100%; height:100%; object-fit:contain; }
        .theme-dark .app-splash-overlay { background:#101810; }
        .release-overlay { position:fixed; inset:0; z-index:100; display:flex; align-items:center; justify-content:center; padding:22px; background:rgba(9,22,15,.68); backdrop-filter:blur(5px); }
        .release-dialog { width:min(100%,390px); padding:25px 22px 20px; border:1px solid rgba(255,255,255,.35); border-radius:24px; background:#fff; color:#24352a; box-shadow:0 22px 70px rgba(0,0,0,.28); text-align:right; direction:rtl; }
        .release-icon { width:48px; height:48px; display:grid; place-items:center; margin-bottom:13px; border-radius:15px; background:#eaf3eb; color:#477b50; }
        .release-dialog h2 { margin:0 0 5px; font-size:21px; color:#203c29; }
        .release-version { display:inline-block; margin-bottom:16px; color:#66816a; font-size:12px; font-weight:800; }
        .release-dialog ul { margin:0; padding:0 19px 0 0; color:#526157; font-size:14px; line-height:1.9; }
        .release-dialog button { width:100%; min-height:46px; margin-top:20px; border:0; border-radius:13px; background:#477b50; color:#fff; font-size:15px; font-weight:800; }
        .theme-dark .release-dialog { background:#202b23; color:#e8efe9; border-color:#46554a; }
        .theme-dark .release-dialog h2 { color:#f0f6f1; }
        .theme-dark .release-dialog ul { color:#c4d0c6; }
        @media (max-width:520px) { .app-shell .content { padding-inline:14px; } }
      `}</style>
      <div className="phone-frame">
        {showSplash && <div className="app-splash-overlay" aria-label="شاشة بداية فلوسي"><img src="/app-assets/splash-screen.png" alt="فلوسي" /></div>}
        {showReleaseNotes && <div className="release-overlay" role="dialog" aria-modal="true" aria-labelledby="release-title"><section className="release-dialog"><div className="release-icon"><Sparkles size={25} /></div><h2 id="release-title">أهلاً بك في تحديث فلوسي الجديد</h2><span className="release-version">الإصدار V{releaseVersion}</span><ul><li>تحسين عرض قوائم العملات العربية والأجنبية.</li><li>تسهيل تحديث أسعار العملات والذهب من زر واحد.</li><li>إضافة التحديث بالسحب لأسفل في القوائم.</li><li>تحسينات على الواجهة وصفحة الإعدادات.</li></ul><button type="button" onClick={dismissReleaseNotes}>فهمت، متابعة التطبيق</button></section></div>}
        <Header tab={tab} />
        {toast && <div className="toast"><Check size={15} /> {toast}</div>}
        <main className="content" onTouchStart={(event) => { touchStartY.current = event.currentTarget.scrollTop <= 1 && event.touches.length === 1 ? event.touches[0].clientY : null; }} onTouchEnd={(event) => { const start = touchStartY.current; touchStartY.current = null; if (start !== null && event.currentTarget.scrollTop <= 1 && event.changedTouches[0].clientY - start > 75 && tab !== "settings" && tab !== "convert") void sync(true); }}>
          {content}
        </main>
        <nav className="bottom-nav">
          {nav.map(({ id, label, icon: Icon }) => (
            <button key={id} className={tab === id ? "selected" : ""} onClick={() => setTab(id as Tab)}>
              <Icon size={19} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
      </div>
    </div>
  );
}