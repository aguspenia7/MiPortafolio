import { NextRequest, NextResponse } from "next/server";
import { executeRadarScan, radarScanParamsSchema } from "@/lib/radar/scanner";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  let body: unknown = {};
  try {
    const raw = await req.text();
    if (raw.trim().length > 0) body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = radarScanParamsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Filtros de escaneo inválidos." },
      { status: 400 },
    );
  }

  try {
    const result = await executeRadarScan(parsed.data);
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error ejecutando escaneo del Radar.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
