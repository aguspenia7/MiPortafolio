import { fetchHyperliquidXyzPrices, resolveYahooTicker } from "@/lib/market/perps";
import { MarketType } from "@/lib/types";

export interface LivePriceQuote {
  price: number;
  venue: "BINANCE_24_7" | "HYPERLIQUID_24_7" | "YAHOO_MARKET";
}

const BINANCE_PRICE_HOSTS = [
  "https://data-api.binance.vision",
  "https://api.binance.com",
];

const YAHOO_HOSTS = [
  "https://query1.finance.yahoo.com",
  "https://query2.finance.yahoo.com",
];

const YAHOO_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Accept: "application/json",
};

async function fetchBinancePrices(symbols: string[]): Promise<Record<string, LivePriceQuote>> {
  const unique = Array.from(new Set(symbols.map((s) => s.trim().toUpperCase()).filter(Boolean)));
  if (unique.length === 0) return {};

  const out: Record<string, LivePriceQuote> = {};
  const param = encodeURIComponent(JSON.stringify(unique));

  for (const host of BINANCE_PRICE_HOSTS) {
    try {
      const res = await fetch(`${host}/api/v3/ticker/price?symbols=${param}`, {
        cache: "no-store",
        signal: AbortSignal.timeout(7_000),
      });
      if (!res.ok) continue;
      const rows = (await res.json()) as Array<{ symbol: string; price: string }>;
      for (const r of rows) {
        const px = Number(r.price);
        if (Number.isFinite(px) && px > 0) {
          out[r.symbol.toUpperCase()] = { price: px, venue: "BINANCE_24_7" };
        }
      }
      if (Object.keys(out).length > 0) return out;
    } catch {
      // try next host
    }
  }

  return out;
}

async function fetchSingleYahooPrice(
  symbol: string,
  market: MarketType,
): Promise<number | null> {
  const ticker = resolveYahooTicker(symbol, market);
  for (const host of YAHOO_HOSTS) {
    try {
      const res = await fetch(
        `${host}/v8/finance/chart/${encodeURIComponent(ticker)}?interval=1d&range=5d`,
        {
          cache: "no-store",
          headers: YAHOO_HEADERS,
          signal: AbortSignal.timeout(7_000),
        },
      );
      if (!res.ok) continue;
      const json = (await res.json()) as {
        chart?: {
          result?: Array<{
            meta?: { regularMarketPrice?: number };
          }>;
        };
      };
      const px = json.chart?.result?.[0]?.meta?.regularMarketPrice;
      if (typeof px === "number" && Number.isFinite(px) && px > 0) {
        return px;
      }
    } catch {
      // try next host
    }
  }
  return null;
}

/**
 * Fetches TRUE 24/7 live perpetual prices:
 * - Crypto -> Binance 24/7
 * - USA Stocks & Commodities -> Hyperliquid HIP-3 `xyz` 24/7 perpetuals FIRST,
 *   falling back to Yahoo Finance only if a ticker isn't on Hyperliquid.
 */
export async function fetchLivePricesWithVenue(
  items: Array<{ symbol: string; market: MarketType }>,
): Promise<Record<string, LivePriceQuote>> {
  const cryptoSyms = items.filter((i) => i.market === "CRYPTO").map((i) => i.symbol);
  const nonCryptoItems = items.filter((i) => i.market !== "CRYPTO");

  const [cryptoMap, hlMap] = await Promise.all([
    fetchBinancePrices(cryptoSyms),
    nonCryptoItems.length > 0
      ? fetchHyperliquidXyzPrices()
      : Promise.resolve({} as Record<string, { price: number; venueSymbol: string }>),
  ]);

  const out: Record<string, LivePriceQuote> = { ...cryptoMap };
  const missingForYahoo: Array<{ symbol: string; market: MarketType }> = [];

  for (const item of nonCryptoItems) {
    const clean = item.symbol.trim().toUpperCase();
    const hl = hlMap[clean];
    if (hl && hl.price > 0) {
      out[clean] = { price: hl.price, venue: "HYPERLIQUID_24_7" };
    } else {
      missingForYahoo.push(item);
    }
  }

  if (missingForYahoo.length > 0) {
    const settled = await Promise.all(
      missingForYahoo.map(async (item) => ({
        sym: item.symbol.trim().toUpperCase(),
        px: await fetchSingleYahooPrice(item.symbol, item.market),
      })),
    );
    for (const row of settled) {
      if (row.px !== null) {
        out[row.sym] = { price: row.px, venue: "YAHOO_MARKET" };
      }
    }
  }

  return out;
}

export async function fetchLivePrices(
  items: Array<{ symbol: string; market: MarketType }>,
): Promise<Record<string, number>> {
  const quotes = await fetchLivePricesWithVenue(items);
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(quotes)) {
    out[k] = v.price;
  }
  return out;
}
