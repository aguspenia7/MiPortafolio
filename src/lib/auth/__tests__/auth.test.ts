import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import {
  PRICING,
  generatePromoCode,
  getEntitlements,
  isEffectivePro,
  normalizePromoCode,
  type AuthUserDTO,
} from "@/lib/auth/plans";

function makeUser(overrides: Partial<AuthUserDTO> = {}): AuthUserDTO {
  return {
    id: "u1",
    email: "test@example.com",
    name: "Test",
    avatarUrl: null,
    role: "USER",
    plan: "FREE",
    planExpiresAt: null,
    isPro: false,
    isAdmin: false,
    hasPassword: true,
    hasGoogle: false,
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

describe("auth password hashing", () => {
  it("hashes and verifies matching password with random salt", () => {
    const h1 = hashPassword("MiClaveSegura123");
    const h2 = hashPassword("MiClaveSegura123");
    expect(h1).not.toEqual(h2);
    expect(h1.startsWith("scrypt$")).toBe(true);
    expect(verifyPassword("MiClaveSegura123", h1)).toBe(true);
    expect(verifyPassword("OtraClave999", h1)).toBe(false);
    expect(verifyPassword("MiClaveSegura123", "invalid-format")).toBe(false);
  });
});

describe("plans and entitlements", () => {
  it("exposes agreed pricing constants", () => {
    expect(PRICING.monthlyArs).toBe(7900);
    expect(PRICING.monthlyUsd).toBe(5);
    expect(PRICING.freeMaxCustomPortfolios).toBe(1);
  });

  it("handles guest, free, active pro, expired pro, and admin correctly", () => {
    const guest = getEntitlements(null);
    expect(guest.isAuthenticated).toBe(false);
    expect(guest.isPro).toBe(false);
    expect(guest.maxCustomPortfolios).toBe(0);

    const free = getEntitlements(makeUser({ plan: "FREE" }));
    expect(free.isAuthenticated).toBe(true);
    expect(free.isPro).toBe(false);
    expect(free.maxCustomPortfolios).toBe(1);
    expect(free.canViewLive2027).toBe(false);
    expect(free.canViewNotifications).toBe(false);
    expect(free.canUseProMode).toBe(false);

    const future = new Date(Date.now() + 10 * 86_400_000).toISOString();
    const activePro = getEntitlements(makeUser({ plan: "PRO", planExpiresAt: future }));
    expect(activePro.isPro).toBe(true);
    expect(activePro.maxCustomPortfolios).toBeGreaterThan(100);
    expect(activePro.canViewLive2027).toBe(true);
    expect(activePro.canViewNotifications).toBe(true);
    expect(activePro.canUseProMode).toBe(true);

    const past = new Date(Date.now() - 86_400_000).toISOString();
    expect(isEffectivePro({ role: "USER", plan: "PRO", planExpiresAt: past })).toBe(false);
    expect(isEffectivePro({ role: "USER", plan: "PRO", planExpiresAt: null })).toBe(true);
    expect(isEffectivePro({ role: "ADMIN", plan: "FREE", planExpiresAt: past })).toBe(true);
  });

  it("normalizes and generates promo codes safely", () => {
    expect(normalizePromoCode("  pro launch 2027! ")).toBe("PRO-LAUNCH-2027");
    const generated = generatePromoCode("VIP");
    expect(generated).toMatch(/^VIP-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  });
});
