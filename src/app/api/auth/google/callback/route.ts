import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { ensureSqliteWal, prisma } from "@/lib/db";
import {
  OAUTH_STATE_COOKIE_NAME,
  createSessionForUser,
  isGoogleOAuthConfigured,
  resolveInitialRoleAndPlan,
  shouldBeAdminEmail,
} from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const origin = req.nextUrl.origin;

  if (!isGoogleOAuthConfigured()) {
    return NextResponse.redirect(`${origin}/?authError=google_not_configured`);
  }

  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const store = await cookies();
  const savedState = store.get(OAUTH_STATE_COOKIE_NAME)?.value;

  store.set(OAUTH_STATE_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 0,
  });

  if (!code || !state || !savedState || state !== savedState) {
    return NextResponse.redirect(`${origin}/?authError=google_state_invalid`);
  }

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID!.trim(),
        client_secret: process.env.GOOGLE_CLIENT_SECRET!.trim(),
        redirect_uri: `${origin}/api/auth/google/callback`,
        grant_type: "authorization_code",
      }).toString(),
    });

    if (!tokenRes.ok) {
      return NextResponse.redirect(`${origin}/?authError=google_token_failed`);
    }

    const tokenJson = (await tokenRes.json()) as { access_token?: string };
    if (!tokenJson.access_token) {
      return NextResponse.redirect(`${origin}/?authError=google_token_failed`);
    }

    const profileRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    });

    if (!profileRes.ok) {
      return NextResponse.redirect(`${origin}/?authError=google_profile_failed`);
    }

    const profile = (await profileRes.json()) as {
      sub?: string;
      email?: string;
      name?: string;
      picture?: string;
    };

    if (!profile.sub || !profile.email) {
      return NextResponse.redirect(`${origin}/?authError=google_profile_failed`);
    }

    const email = profile.email.trim().toLowerCase();
    await ensureSqliteWal();

    let user = await prisma.user.findFirst({
      where: {
        OR: [{ googleId: profile.sub }, { email }],
      },
    });

    if (user) {
      const promoteAdmin = shouldBeAdminEmail(email);
      user = await prisma.user.update({
        where: { id: user.id },
        data: {
          googleId: user.googleId ?? profile.sub,
          name: user.name ?? profile.name ?? null,
          avatarUrl: profile.picture ?? user.avatarUrl ?? null,
          ...(promoteAdmin
            ? { role: "ADMIN", plan: "PRO", planExpiresAt: null }
            : {}),
        },
      });
    } else {
      const { role, plan } = await resolveInitialRoleAndPlan(email);
      user = await prisma.user.create({
        data: {
          email,
          googleId: profile.sub,
          name: profile.name ?? email.split("@")[0],
          avatarUrl: profile.picture ?? null,
          role,
          plan,
        },
      });
    }

    await createSessionForUser(user.id);
    return NextResponse.redirect(`${origin}/?welcome=google`);
  } catch (err) {
    console.error("[GET /api/auth/google/callback]", err);
    return NextResponse.redirect(`${origin}/?authError=google_callback_error`);
  }
}
