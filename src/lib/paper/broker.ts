import { MarketType } from "@/lib/types";
import { BybitBroker } from "./bybit";

export type ExecutionMode = "PAPER" | "BYBIT_TESTNET" | "BYBIT_LIVE";

export interface BrokerOrderRequest {
  signalKey?: string;
  symbol: string;
  market: MarketType;
  side: "LONG" | "SHORT";
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  allocatedUsd: number;
  quantity: number;
}

export interface BrokerOrderResult {
  externalOrderId: string;
  filledPrice: number;
  mode: ExecutionMode;
}

/**
 * Clean execution abstraction so the Radar & Portfolio engine runs on local
 * SQLite Demo (`PAPER`) by default and switches seamlessly to `BybitBroker`
 * (Bybit V5 Linear Perpetuals API) when credentials are configured.
 */
export interface ExecutionBroker {
  readonly mode: ExecutionMode;
  openOrder(req: BrokerOrderRequest): Promise<BrokerOrderResult>;
  closeOrder(
    symbol: string,
    side: "LONG" | "SHORT",
    qty: number,
    markPrice: number,
  ): Promise<BrokerOrderResult>;
}

export class PaperBroker implements ExecutionBroker {
  readonly mode: ExecutionMode = "PAPER";

  async openOrder(req: BrokerOrderRequest): Promise<BrokerOrderResult> {
    return {
      externalOrderId: `paper-open-${Date.now()}-${req.symbol}`,
      filledPrice: req.entryPrice,
      mode: this.mode,
    };
  }

  async closeOrder(
    symbol: string,
    _side: "LONG" | "SHORT",
    _qty: number,
    markPrice: number,
  ): Promise<BrokerOrderResult> {
    return {
      externalOrderId: `paper-close-${Date.now()}-${symbol}`,
      filledPrice: markPrice,
      mode: this.mode,
    };
  }
}

export { BybitBroker };

export function getActiveBroker(mode: ExecutionMode = "PAPER"): ExecutionBroker {
  if (mode === "BYBIT_TESTNET" || mode === "BYBIT_LIVE") {
    const apiKey = process.env.BYBIT_API_KEY?.trim();
    const apiSecret = process.env.BYBIT_API_SECRET?.trim();
    if (apiKey && apiSecret) {
      return new BybitBroker({
        apiKey,
        apiSecret,
        testnet: mode === "BYBIT_TESTNET",
      });
    }
  }
  return new PaperBroker();
}
