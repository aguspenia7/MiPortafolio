import { NextResponse } from "next/server";
import { PRICING } from "@/lib/auth/plans";
import { getCurrentUser, isGoogleOAuthConfigured } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  return NextResponse.json({
    user,
    googleEnabled: isGoogleOAuthConfigured(),
    pricing: PRICING,
  });
}
