import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { DEFAULT_ACCOUNT_ID, resetPaperAccount } from "@/lib/paper/portfolio";

export const dynamic = "force-dynamic";

const resetSchema = z.object({
  accountId: z.string().trim().min(1).max(60).optional(),
  initialBalance: z.coerce.number().min(100).max(10_000_000).default(10000),
});

export async function POST(req: NextRequest) {
  let body: unknown = {};
  try {
    const raw = await req.text();
    if (raw.trim()) body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = resetSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Monto inicial inválido." }, { status: 400 });
  }

  const targetId = parsed.data.accountId || DEFAULT_ACCOUNT_ID;

  try {
    const portfolio = await resetPaperAccount(parsed.data.initialBalance, targetId);
    return NextResponse.json(portfolio);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Error reiniciando la cuenta demo.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
