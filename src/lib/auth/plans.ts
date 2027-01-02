export type UserRole = "USER" | "ADMIN";
export type UserPlan = "FREE" | "PRO";

export interface AuthUserDTO {
  id: string;
  email: string;
  name: string | null;
  avatarUrl: string | null;
  role: UserRole;
  plan: UserPlan;
  planExpiresAt: string | null;
  isPro: boolean;
  isAdmin: boolean;
  hasPassword: boolean;
  hasGoogle: boolean;
  createdAt: string;
}

export interface UserEntitlements {
  isAuthenticated: boolean;
  isPro: boolean;
  isAdmin: boolean;
  maxCustomPortfolios: number;
  canUseProMode: boolean;
  canViewLive2027: boolean;
  canViewNotifications: boolean;
  canUseRadar: boolean;
}

export const LAUNCH_FREE_MODE = process.env.NEXT_PUBLIC_PAYWALL_ENABLED !== "true";

export const PRICING = {
  monthlyArs: 7900,
  annualArs: 79000,
  monthlyUsd: 5,
  annualUsd: 50,
  freeMaxCustomPortfolios: 1,
} as const;

export function isEffectivePro(
  user:
    | {
        plan: string;
        role: string;
        planExpiresAt: Date | string | null;
      }
    | null
    | undefined,
  nowMs = Date.now(),
  opts?: { ignoreLaunchMode?: boolean },
): boolean {
  if (!user) return false;
  if (user.role === "ADMIN") return true;
  if (LAUNCH_FREE_MODE && !opts?.ignoreLaunchMode) return true;
  if (user.plan !== "PRO") return false;
  if (!user.planExpiresAt) return true;
  const expMs =
    user.planExpiresAt instanceof Date
      ? user.planExpiresAt.getTime()
      : new Date(user.planExpiresAt).getTime();
  return Number.isFinite(expMs) && expMs > nowMs;
}

export function getEntitlements(user: AuthUserDTO | null): UserEntitlements {
  if (!user) {
    return {
      isAuthenticated: false,
      isPro: false,
      isAdmin: false,
      maxCustomPortfolios: 0,
      canUseProMode: false,
      canViewLive2027: false,
      canViewNotifications: false,
      canUseRadar: false,
    };
  }

  const pro = isEffectivePro(user);
  const admin = user.role === "ADMIN";
  return {
    isAuthenticated: true,
    isPro: pro,
    isAdmin: admin,
    maxCustomPortfolios: pro ? 9999 : PRICING.freeMaxCustomPortfolios,
    canUseProMode: pro,
    canViewLive2027: pro,
    canViewNotifications: pro,
    canUseRadar: pro,
  };
}

export function normalizePromoCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "-")
    .replace(/[^A-Z0-9-]/g, "");
}

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generatePromoCode(prefix = "PRO"): string {
  const cleanPrefix = normalizePromoCode(prefix).slice(0, 8) || "PRO";
  const segment = () => {
    let out = "";
    for (let i = 0; i < 4; i++) {
      out += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    }
    return out;
  };
  return `${cleanPrefix}-${segment()}-${segment()}`;
}
