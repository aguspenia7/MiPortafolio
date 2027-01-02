import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ensureSqliteWal, prisma } from "@/lib/db";
import { verifyPassword } from "@/lib/auth/password";
import {
  createSessionForUser,
  shouldBeAdminEmail,
  toAuthUserDTO,
} from "@/lib/auth/session";

export const dynamic = "force-dynamic";

const loginSchema = z.object({
  email: z.string().trim().email("Ingresá un email válido."),
  password: z.string().min(1, "Ingresá tu contraseña."),
});

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Datos inválidos." },
      { status: 400 },
    );
  }

  const email = parsed.data.email.toLowerCase();

  try {
    await ensureSqliteWal();
    let user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return NextResponse.json(
        { error: "Email o contraseña incorrectos." },
        { status: 401 },
      );
    }

    if (!user.passwordHash) {
      return NextResponse.json(
        {
          error:
            "Esta cuenta fue creada con Google. Ingresá usando el botón \"Continuar con Google\".",
        },
        { status: 400 },
      );
    }

    if (!verifyPassword(parsed.data.password, user.passwordHash)) {
      return NextResponse.json(
        { error: "Email o contraseña incorrectos." },
        { status: 401 },
      );
    }

    if (shouldBeAdminEmail(email) && (user.role !== "ADMIN" || user.plan !== "PRO")) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: { role: "ADMIN", plan: "PRO", planExpiresAt: null },
      });
    }

    await createSessionForUser(user.id);
    return NextResponse.json({ user: toAuthUserDTO(user) });
  } catch (err) {
    console.error("[POST /api/auth/login]", err);
    return NextResponse.json(
      { error: "No se pudo iniciar sesión en este momento." },
      { status: 500 },
    );
  }
}
