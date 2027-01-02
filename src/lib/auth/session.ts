import crypto from "crypto";
import { cookies } from "next/headers";
import { ensureSqliteWal, prisma } from "@/lib/db";
import {
  AuthUserDTO,
  UserPlan,
  UserRole,
  isEffectivePro,
} from "@/lib/auth/plans";

export const SESSION_COOKIE_NAME = "mp_session";
export const OAUTH_STATE_COOKIE_NAME = "mp_oauth_state";
const SESSION_DURATION_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

function hashSessionToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim(),
  );
}

export function shouldBeAdminEmail(email: string): boolean {
  const raw = process.env.ADMIN_EMAILS ?? "";
  if (!raw.trim()) return false;
  const list = raw
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return list.includes(email.trim().toLowerCase());
}

export async function resolveInitialRoleAndPlan(
  email: string,
): Promise<{ role: UserRole; plan: UserPlan }> {
  await ensureSqliteWal();
  if (shouldBeAdminEmail(email)) {
    return { role: "ADMIN", plan: "PRO" };
  }
  const existingAdmins = await prisma.user.count({ where: { role: "ADMIN" } });
  if (existingAdmins === 0) {
    return { role: "ADMIN", plan: "PRO" };
  }
  return { role: "USER", plan: "FREE" };
}

export function toAuthUserDTO(u: {
  id: string;
  email: string;
  name: string | null;
  avatarUrl: string | null;
  passwordHash: string | null;
  googleId: string | null;
  role: string;
  plan: string;
  planExpiresAt: Date | null;
  createdAt: Date;
}): AuthUserDTO {
  const effectivePro = isEffectivePro(u);
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    avatarUrl: u.avatarUrl,
    role: u.role === "ADMIN" ? "ADMIN" : "USER",
    plan: effectivePro ? "PRO" : "FREE",
    planExpiresAt: u.planExpiresAt ? u.planExpiresAt.toISOString() : null,
    isPro: effectivePro,
    isAdmin: u.role === "ADMIN",
    hasPassword: Boolean(u.passwordHash),
    hasGoogle: Boolean(u.googleId),
    createdAt: u.createdAt.toISOString(),
  };
}

export async function createSessionForUser(userId: string): Promise<void> {
  await ensureSqliteWal();
  const rawToken = crypto.randomBytes(32).toString("base64url");
  const tokenHash = hashSessionToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);

  await prisma.userSession.create({
    data: { userId, tokenHash, expiresAt },
  });

  const store = await cookies();
  store.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    expires: expiresAt,
  });
}

export async function getCurrentUser(): Promise<AuthUserDTO | null> {
  try {
    await ensureSqliteWal();
    const store = await cookies();
    const rawToken = store.get(SESSION_COOKIE_NAME)?.value;
    if (!rawToken) return null;

    const tokenHash = hashSessionToken(rawToken);
    const session = await prisma.userSession.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!session) return null;
    if (session.expiresAt.getTime() <= Date.now()) {
      await prisma.userSession.delete({ where: { id: session.id } }).catch(() => {});
      return null;
    }

    const u = session.user;
    if (
      u.role !== "ADMIN" &&
      u.plan === "PRO" &&
      u.planExpiresAt &&
      u.planExpiresAt.getTime() <= Date.now()
    ) {
      const updated = await prisma.user.update({
        where: { id: u.id },
        data: { plan: "FREE" },
      });
      return toAuthUserDTO(updated);
    }

    return toAuthUserDTO(u);
  } catch {
    return null;
  }
}

export async function clearCurrentSession(): Promise<void> {
  try {
    await ensureSqliteWal();
    const store = await cookies();
    const rawToken = store.get(SESSION_COOKIE_NAME)?.value;
    if (rawToken) {
      const tokenHash = hashSessionToken(rawToken);
      await prisma.userSession.deleteMany({ where: { tokenHash } }).catch(() => {});
    }
    store.set(SESSION_COOKIE_NAME, "", {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: process.env.NODE_ENV === "production",
      maxAge: 0,
    });
  } catch {
    // ignore cookie cleanup failure
  }
}
