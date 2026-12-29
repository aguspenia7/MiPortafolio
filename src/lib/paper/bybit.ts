import crypto from "crypto";
import type {
  BrokerOrderRequest,
  BrokerOrderResult,
  ExecutionBroker,
  ExecutionMode,
} from "./broker";

export interface BybitSignParams {
  timestamp: string;
  apiKey: string;
  apiSecret: string;
  recvWindow?: string;
  payload: string;
}

/**
 * Generates the official Bybit V5 HMAC-SHA256 signature:
 * HMAC_SHA256(secret, timestamp + api_key + recv_window + queryStringOrJsonBody)
 */
export function signBybitV5Request(params: BybitSignParams): string {
  const recvWindow = params.recvWindow ?? "5000";
  const preSign = `${params.timestamp}${params.apiKey}${recvWindow}${params.payload}`;
  return crypto
    .createHmac("sha256", params.apiSecret)
    .update(preSign)
    .digest("hex");
}

export interface BybitBrokerConfig {
  apiKey: string;
  apiSecret: string;
  testnet?: boolean;
  recvWindow?: string;
}

interface BybitV5Response<T = Record<string, unknown>> {
  retCode: number;
  retMsg: string;
  result?: T;
}

function normalizeBybitLinearSymbol(symbol: string): string {
  const clean = symbol.trim().toUpperCase();
  return clean.endsWith("USDT") ? clean : `${clean}USDT`;
}

/**
 * Production-ready Bybit V5 Linear Perpetuals execution adapter.
 * Implements `ExecutionBroker` so QuantRadar can move seamlessly from
 * local SQLite Demo (`PAPER`) to Bybit Testnet or Mainnet.
 */
export class BybitBroker implements ExecutionBroker {
  readonly mode: ExecutionMode;
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly apiSecret: string;
  private readonly recvWindow: string;

  constructor(config: BybitBrokerConfig) {
    const testnet = config.testnet ?? true;
    this.mode = testnet ? "BYBIT_TESTNET" : "BYBIT_LIVE";
    this.baseUrl = testnet
      ? "https://api-testnet.bybit.com"
      : "https://api.bybit.com";
    this.apiKey = config.apiKey;
    this.apiSecret = config.apiSecret;
    this.recvWindow = config.recvWindow ?? "5000";
  }

  private async postSigned<T>(
    path: string,
    body: Record<string, unknown>,
  ): Promise<BybitV5Response<T>> {
    const payload = JSON.stringify(body);
    const timestamp = Date.now().toString();
    const signature = signBybitV5Request({
      timestamp,
      apiKey: this.apiKey,
      apiSecret: this.apiSecret,
      recvWindow: this.recvWindow,
      payload,
    });

    const res = await fetch(`${this.baseUrl}${path}`, {
      method: "POST",
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
      headers: {
        "Content-Type": "application/json",
        "X-BAPI-API-KEY": this.apiKey,
        "X-BAPI-TIMESTAMP": timestamp,
        "X-BAPI-RECV-WINDOW": this.recvWindow,
        "X-BAPI-SIGN": signature,
      },
      body: payload,
    });

    if (!res.ok) {
      throw new Error(`Bybit V5 HTTP ${res.status} on ${path}`);
    }

    return (await res.json()) as BybitV5Response<T>;
  }

  private async trySetLeverage(symbol: string, leverage: number): Promise<void> {
    const levStr = String(Math.max(1, Math.min(25, Math.round(leverage))));
    try {
      await this.postSigned("/v5/position/set-leverage", {
        category: "linear",
        symbol,
        buyLeverage: levStr,
        sellLeverage: levStr,
      });
    } catch {
      // Ignore retCode 110043 ("leverage not modified") or unsupported symbol errors
    }
  }

  async openOrder(req: BrokerOrderRequest): Promise<BrokerOrderResult> {
    const bybitSymbol = normalizeBybitLinearSymbol(req.symbol);
    const impliedLeverage =
      req.allocatedUsd > 0 ? (req.quantity * req.entryPrice) / req.allocatedUsd : 2;
    await this.trySetLeverage(bybitSymbol, impliedLeverage);

    const qtyStr = req.quantity >= 1 ? req.quantity.toFixed(3) : req.quantity.toFixed(5);

    const json = await this.postSigned<{ orderId?: string }>("/v5/order/create", {
      category: "linear",
      symbol: bybitSymbol,
      side: req.side === "LONG" ? "Buy" : "Sell",
      orderType: "Market",
      qty: qtyStr,
      takeProfit: req.takeProfit.toFixed(4),
      stopLoss: req.stopLoss.toFixed(4),
      tpslMode: "Full",
      timeInForce: "GTC",
    });

    if (json.retCode !== 0) {
      throw new Error(`Bybit V5 openOrder failed (${json.retCode}): ${json.retMsg}`);
    }

    return {
      externalOrderId: json.result?.orderId ?? `bybit-${Date.now()}`,
      filledPrice: req.entryPrice,
      mode: this.mode,
    };
  }

  async closeOrder(
    symbol: string,
    side: "LONG" | "SHORT",
    qty: number,
    markPrice: number,
  ): Promise<BrokerOrderResult> {
    const bybitSymbol = normalizeBybitLinearSymbol(symbol);
    const qtyStr = qty >= 1 ? qty.toFixed(3) : qty.toFixed(5);

    const json = await this.postSigned<{ orderId?: string }>("/v5/order/create", {
      category: "linear",
      symbol: bybitSymbol,
      side: side === "LONG" ? "Sell" : "Buy",
      orderType: "Market",
      qty: qtyStr,
      reduceOnly: true,
      timeInForce: "GTC",
    });

    if (json.retCode !== 0) {
      throw new Error(`Bybit V5 closeOrder failed (${json.retCode}): ${json.retMsg}`);
    }

    return {
      externalOrderId: json.result?.orderId ?? `bybit-close-${Date.now()}`,
      filledPrice: markPrice,
      mode: this.mode,
    };
  }
}
