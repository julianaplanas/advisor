// Static data: starting portfolio, known tickers, colours, research topics.
export const DEFAULT_PORTFOLIO = [
  { id:"nvda",   platform:"eToro",      name:"NVDA",               value:2800, type:"stock",  region:"US",     ticker:"NVDA",    annualFee:0,    invested:2800, units:null },
  { id:"sxr8",   platform:"eToro",      name:"SXR8 (S&P 500 ETF)", value:2400, type:"etf",    region:"US",     ticker:"SXR8.DE", annualFee:0.07, invested:2400, units:null },
  { id:"qdve",   platform:"eToro",      name:"QDVE (Tech ETF)",    value:1800, type:"etf",    region:"US",     ticker:"QDVE.MI", annualFee:0.35, invested:1800, units:null },
  { id:"net",    platform:"eToro",      name:"NET",                value:900,  type:"stock",  region:"US",     ticker:"NET",     annualFee:0,    invested:900,  units:null },
  { id:"aapl",   platform:"eToro",      name:"AAPL",               value:850,  type:"stock",  region:"US",     ticker:"AAPL",    annualFee:0,    invested:850,  units:null },
  { id:"msft",   platform:"eToro",      name:"MSFT",               value:820,  type:"stock",  region:"US",     ticker:"MSFT",    annualFee:0,    invested:820,  units:null },
  { id:"meli",   platform:"eToro",      name:"MELI",               value:750,  type:"stock",  region:"EM",     ticker:"MELI",    annualFee:0,    invested:750,  units:null },
  { id:"ddog",   platform:"eToro",      name:"DDOG",               value:600,  type:"stock",  region:"US",     ticker:"DDOG",    annualFee:0,    invested:600,  units:null },
  { id:"vrtx",   platform:"eToro",      name:"VRTX",               value:550,  type:"stock",  region:"US",     ticker:"VRTX",    annualFee:0,    invested:550,  units:null },
  { id:"abbv",   platform:"eToro",      name:"ABBV",               value:500,  type:"stock",  region:"US",     ticker:"ABBV",    annualFee:0,    invested:500,  units:null },
  { id:"vgwd",   platform:"eToro",      name:"VGWD (Dividend ETF)",value:480,  type:"etf",    region:"EU",     ticker:"VHYD.AS", annualFee:0.29, invested:480,  units:null },
  { id:"idem",   platform:"eToro",      name:"IDEM (Italy ETF)",   value:320,  type:"etf",    region:"EU",     ticker:"IDEM.MI", annualFee:0.35, invested:320,  units:null },
  { id:"bayn",   platform:"eToro",      name:"BAYN",               value:290,  type:"stock",  region:"EU",     ticker:"BAYN.DE", annualFee:0,    invested:290,  units:null },
  { id:"ypf",    platform:"eToro",      name:"YPF",                value:280,  type:"stock",  region:"EM",     ticker:"YPF",     annualFee:0,    invested:280,  units:null },
  { id:"vrns",   platform:"eToro",      name:"VRNS",               value:210,  type:"stock",  region:"US",     ticker:"VRNS",    annualFee:0,    invested:210,  units:null },
  { id:"other",  platform:"eToro",      name:"Other",              value:390,  type:"stock",  region:"US",     ticker:null,      annualFee:0,    invested:390,  units:null },
  { id:"eth",    platform:"Binance",    name:"ETH",                value:2149, type:"crypto", region:"Crypto", ticker:"ETH",     annualFee:0,    invested:2149, units:null },
  { id:"btc",    platform:"Binance",    name:"BTC",                value:1329, type:"crypto", region:"Crypto", ticker:"BTC",     annualFee:0,    invested:1329, units:null },
  { id:"sol",    platform:"Binance",    name:"SOL",                value:334,  type:"crypto", region:"Crypto", ticker:"SOL",     annualFee:0,    invested:334,  units:null },
  { id:"stable", platform:"Binance",    name:"USDT/DAI",           value:125,  type:"crypto", region:"Crypto", ticker:null,      annualFee:0,    invested:125,  units:null },
  { id:"amw",    platform:"BBVA Spain", name:"Amundi World Eq.",   value:2720, type:"fund",   region:"Global", ticker:null,      annualFee:0.38, invested:2720, units:null },
  { id:"amb",    platform:"BBVA Spain", name:"Amundi Bond Agg.",   value:304,  type:"fund",   region:"Global", ticker:null,      annualFee:0.15, invested:304,  units:null },
  { id:"rev",    platform:"Revolut",    name:"Emergency Cash",     value:2001, type:"cash",   region:"EU",     ticker:null,      annualFee:0,    invested:2001, units:null },
];

export const RESEARCH_PRESETS = [
  { id:"spain-tax",        label:"🇪🇸 Spain tax on investments",         query:"Spain investment tax 2026: capital gains rates, BBVA fund tax efficiency, ETF taxation for residents." },
  { id:"argentina-escape", label:"🇦🇷 Getting money out of ARS",         query:"Best legal strategies 2026 for Argentine residents to move ARS savings into USD or EUR. MEP dollar, CCL, Cedears." },
  { id:"bold-etfs",        label:"📈 Bold but diversified ETFs",          query:"Best high-growth ETFs 2026 for aggressive long-term investing. Thematic, EM, small cap, on eToro or BBVA." },
  { id:"crypto-strategy",  label:"₿ Crypto long-term strategy",           query:"Bitcoin Ethereum long-term hold 2026. DCA during dips. Tax treatment of crypto gains in Spain." },
  { id:"dual-resident",    label:"🌍 Spain + Argentina dual tax strategy", query:"Investment tax optimisation for someone with assets in Spain and Argentina 2026. Double taxation treaties, where to book gains." },
];

// Colours are picked to stay readable on both the light and dark theme.
export const PLATFORM_COLORS = { "eToro":"#16a34a", "Binance":"#d4a106", "BBVA Spain":"#2563eb", "Revolut":"#8b5cf6", "Other":"#64748b" };
export const TYPE_COLORS     = { stock:"#6366f1", etf:"#0ea5e9", crypto:"#f59e0b", fund:"#10b981", cash:"#94a3b8" };
export const REGION_COLORS   = { US:"#6366f1", EU:"#0ea5e9", EM:"#f59e0b", Crypto:"#f97316", Global:"#10b981" };

export const TYPE_LABELS   = { stock:"Stocks", etf:"ETFs", crypto:"Crypto", fund:"Funds", cash:"Cash" };
export const REGION_LABELS = { US:"United States", EU:"Europe", EM:"Emerging markets", Crypto:"Crypto", Global:"Global" };
export const TYPES   = ["stock","etf","crypto","fund","cash"];
export const REGIONS = ["US","EU","EM","Crypto","Global"];

// ─── ASSET LOOKUP ─────────────────────────────────────────────────────────────
// Type a known ticker → all fields auto-fill. User only needs name + invested.
export const ASSET_LOOKUP = {
  // US Stocks
  NVDA:  { name:"NVDA",  ticker:"NVDA",    type:"stock", region:"US",     platform:"eToro",      annualFee:0 },
  AAPL:  { name:"AAPL",  ticker:"AAPL",    type:"stock", region:"US",     platform:"eToro",      annualFee:0 },
  MSFT:  { name:"MSFT",  ticker:"MSFT",    type:"stock", region:"US",     platform:"eToro",      annualFee:0 },
  AMZN:  { name:"AMZN",  ticker:"AMZN",    type:"stock", region:"US",     platform:"eToro",      annualFee:0 },
  GOOGL: { name:"GOOGL", ticker:"GOOGL",   type:"stock", region:"US",     platform:"eToro",      annualFee:0 },
  GOOG:  { name:"GOOG",  ticker:"GOOG",    type:"stock", region:"US",     platform:"eToro",      annualFee:0 },
  META:  { name:"META",  ticker:"META",    type:"stock", region:"US",     platform:"eToro",      annualFee:0 },
  TSLA:  { name:"TSLA",  ticker:"TSLA",    type:"stock", region:"US",     platform:"eToro",      annualFee:0 },
  NET:   { name:"NET",   ticker:"NET",     type:"stock", region:"US",     platform:"eToro",      annualFee:0 },
  DDOG:  { name:"DDOG",  ticker:"DDOG",    type:"stock", region:"US",     platform:"eToro",      annualFee:0 },
  VRTX:  { name:"VRTX",  ticker:"VRTX",    type:"stock", region:"US",     platform:"eToro",      annualFee:0 },
  ABBV:  { name:"ABBV",  ticker:"ABBV",    type:"stock", region:"US",     platform:"eToro",      annualFee:0 },
  MELI:  { name:"MELI",  ticker:"MELI",    type:"stock", region:"EM",     platform:"eToro",      annualFee:0 },
  YPF:   { name:"YPF",   ticker:"YPF",     type:"stock", region:"EM",     platform:"eToro",      annualFee:0 },
  VRNS:  { name:"VRNS",  ticker:"VRNS",    type:"stock", region:"US",     platform:"eToro",      annualFee:0 },
  AMD:   { name:"AMD",   ticker:"AMD",     type:"stock", region:"US",     platform:"eToro",      annualFee:0 },
  INTC:  { name:"INTC",  ticker:"INTC",    type:"stock", region:"US",     platform:"eToro",      annualFee:0 },
  NFLX:  { name:"NFLX",  ticker:"NFLX",    type:"stock", region:"US",     platform:"eToro",      annualFee:0 },
  CRM:   { name:"CRM",   ticker:"CRM",     type:"stock", region:"US",     platform:"eToro",      annualFee:0 },
  SHOP:  { name:"SHOP",  ticker:"SHOP",    type:"stock", region:"US",     platform:"eToro",      annualFee:0 },
  COIN:  { name:"COIN",  ticker:"COIN",    type:"stock", region:"US",     platform:"eToro",      annualFee:0 },
  PLTR:  { name:"PLTR",  ticker:"PLTR",    type:"stock", region:"US",     platform:"eToro",      annualFee:0 },
  SNOW:  { name:"SNOW",  ticker:"SNOW",    type:"stock", region:"US",     platform:"eToro",      annualFee:0 },
  V:     { name:"V",     ticker:"V",       type:"stock", region:"US",     platform:"eToro",      annualFee:0 },
  MA:    { name:"MA",    ticker:"MA",      type:"stock", region:"US",     platform:"eToro",      annualFee:0 },
  JPM:   { name:"JPM",   ticker:"JPM",     type:"stock", region:"US",     platform:"eToro",      annualFee:0 },
  TS:    { name:"TS (Tenaris)", ticker:"TS", type:"stock", region:"EM",   platform:"eToro",      annualFee:0 },
  // EU Stocks
  BAYN:  { name:"BAYN",  ticker:"BAYN.DE", type:"stock", region:"EU",     platform:"eToro",      annualFee:0 },
  SAP:   { name:"SAP",   ticker:"SAP.DE",  type:"stock", region:"EU",     platform:"eToro",      annualFee:0 },
  ASML:  { name:"ASML",  ticker:"ASML",    type:"stock", region:"EU",     platform:"eToro",      annualFee:0 },
  // ETFs
  SXR8:  { name:"SXR8 (S&P 500 ETF)",  ticker:"SXR8.DE", type:"etf", region:"US",     platform:"eToro", annualFee:0.07 },
  VWCE:  { name:"VWCE (World ETF)",     ticker:"VWCE.DE", type:"etf", region:"Global", platform:"eToro", annualFee:0.22 },
  QDVE:  { name:"QDVE (Tech ETF)",      ticker:"QDVE.DE", type:"etf", region:"US",     platform:"eToro", annualFee:0.35 },
  IDEM:  { name:"IDEM (Italy ETF)",     ticker:"IDEM.MI", type:"etf", region:"EU",     platform:"eToro", annualFee:0.35 },
  VHYD:  { name:"VHYD (Dividend ETF)",  ticker:"VHYD.AS", type:"etf", region:"EU",     platform:"eToro", annualFee:0.29 },
  VGWD:  { name:"VGWD (Dividend ETF)",  ticker:"VHYD.AS", type:"etf", region:"EU",     platform:"eToro", annualFee:0.29 },
  CSPX:  { name:"CSPX (S&P 500 ETF)",  ticker:"CSPX.L",  type:"etf", region:"US",     platform:"eToro", annualFee:0.07 },
  QQQ:   { name:"QQQ (NASDAQ ETF)",    ticker:"QQQ",     type:"etf", region:"US",     platform:"eToro", annualFee:0.20 },
  SPY:   { name:"SPY (S&P 500 ETF)",   ticker:"SPY",     type:"etf", region:"US",     platform:"eToro", annualFee:0.09 },
  VTI:   { name:"VTI (US Total Mkt)",  ticker:"VTI",     type:"etf", region:"US",     platform:"eToro", annualFee:0.03 },
  EQQQ:  { name:"EQQQ (NASDAQ ETF)",   ticker:"EQQQ.L",  type:"etf", region:"US",     platform:"eToro", annualFee:0.30 },
  // Crypto
  BTC:    { name:"BTC",   ticker:"BTC",   type:"crypto", region:"Crypto", platform:"Binance", annualFee:0 },
  ETH:    { name:"ETH",   ticker:"ETH",   type:"crypto", region:"Crypto", platform:"Binance", annualFee:0 },
  SOL:    { name:"SOL",   ticker:"SOL",   type:"crypto", region:"Crypto", platform:"Binance", annualFee:0 },
  BNB:    { name:"BNB",   ticker:"BNB",   type:"crypto", region:"Crypto", platform:"Binance", annualFee:0 },
  MATIC:  { name:"MATIC", ticker:"MATIC", type:"crypto", region:"Crypto", platform:"Binance", annualFee:0 },
  ADA:    { name:"ADA",   ticker:"ADA",   type:"crypto", region:"Crypto", platform:"Binance", annualFee:0 },
  AVAX:   { name:"AVAX",  ticker:"AVAX",  type:"crypto", region:"Crypto", platform:"Binance", annualFee:0 },
  LINK:   { name:"LINK",  ticker:"LINK",  type:"crypto", region:"Crypto", platform:"Binance", annualFee:0 },
  XRP:    { name:"XRP",   ticker:"XRP",   type:"crypto", region:"Crypto", platform:"Binance", annualFee:0 },
  DOT:    { name:"DOT",   ticker:"DOT",   type:"crypto", region:"Crypto", platform:"Binance", annualFee:0 },
  USDT:   { name:"USDT",  ticker:null,    type:"crypto", region:"Crypto", platform:"Binance", annualFee:0 },
  USDC:   { name:"USDC",  ticker:null,    type:"crypto", region:"Crypto", platform:"Binance", annualFee:0 },
};

export const PLATFORM_FEE_INFO = {
  "eToro":      { rate:"0% commission",        note:"Spread on each trade (0.09%–3%). $5 withdrawal. 1.5% currency conversion if non-USD." },
  "Binance":    { rate:"0.1% per trade",        note:"0.075% if paying fees in BNB. Network fees on withdrawal." },
  "BBVA Spain": { rate:"No transaction fee",    note:"Fund TER baked into price. No buy/sell fees for own funds." },
  "Revolut":    { rate:"1 free trade/mo (Std)", note:"€1 per trade after free allowance. Unlimited on paid plans." },
};
