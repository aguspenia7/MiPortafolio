import { NextRequest, NextResponse } from "next/server";
import { ensureSqliteWal, prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!id) {
    return NextResponse.json({ error: "ID requerido." }, { status: 400 });
  }

  try {
    await ensureSqliteWal();
    const existing = await prisma.strategy.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Estrategia no encontrada." }, { status: 404 });
    }
    await prisma.strategy.delete({ where: { id } });
    return NextResponse.json({ deleted: true, id });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error eliminando estrategia.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
