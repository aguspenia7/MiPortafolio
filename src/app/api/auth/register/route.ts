import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ensureSqliteWal, prisma } from "@/lib/db";
import { hashPassword } from "@/lib/auth/password";
import {
  createSessionForUser,
  resolveInitialRoleAndPlan,
  toAuthUserDTO,
} from "@/lib/auth/session";

export const dynamic = "force-dynamic";

const registerSchema = z.object({
  name: z.string().trim().min(2, "Ingresá tu nombre (mínimo 2 caracteres).").max(60),
  email: z.string().trim().email("Ingresá un email válido.").max(120),
  password: z
    .string()
    .min(8, "La contraseña debe tener al menos 8 caracteres.")
    .max(128),
});

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Datos inválidos." },
      { status: 400 },
    );
  }

  const email = parsed.data.email.toLowerCase();

  try {
    await ensureSqliteWal();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json(
        { error: "Ya existe una cuenta registrada con ese email." },
        { status: 409 },
      );
    }

    const { role, plan } = await resolveInitialRoleAndPlan(email);
    const passwordHash = hashPassword(parsed.data.password);

    const created = await prisma.user.create({
      data: {
        email,
        name: parsed.data.name,
        passwordHash,
        role,
        plan,
      },
    });

    await createSessionForUser(created.id);
    return NextResponse.json({ user: toAuthUserDTO(created) }, { status: 201 });
  } catch (err) {
    console.error("[POST /api/auth/register]", err);
    return NextResponse.json(
      { error: "No se pudo crear la cuenta en este momento." },
      { status: 500 },
    );
  }
}
