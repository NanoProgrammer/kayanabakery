import { NextResponse, after } from "next/server";
import { auth } from "@/lib/auth/auth";
import { prisma } from "@/lib/prisma";
import { squareClient } from "@/lib/square/client";
import { syncMembershipChange } from "@/lib/brevo/sync";
import { syncCustomerToSanity } from "@/lib/sanity/sync-customers";

export async function DELETE() {
  try {
    const session = await auth();
    const userId = (session?.user as any)?.id;
    if (!userId) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }

    const membership = await prisma.membership.findUnique({
      where: { userId },
      include: { user: { select: { email: true, preferredLang: true } } },
    });

    if (!membership || membership.status !== "ACTIVE") {
      return NextResponse.json({ error: "No active membership" }, { status: 404 });
    }

    // Disable the saved card in Square so it can't be charged again
    if (membership.squareCardId) {
      try {
        await squareClient.cards.disable({ cardId: membership.squareCardId });
      } catch (err: any) {
        console.warn("[membership/cancel] failed to disable card:", err.message);
        // Don't block cancellation if this fails — continue anyway
      }
    }

    const now = new Date();

    await prisma.membership.update({
      where: { userId },
      data: {
        status: "CANCELED",
        cancelledAt: now,
        endsAt: membership.renewsAt ?? now, // benefits last until renewal date
      },
    });

    if (membership.user?.email) {
      syncMembershipChange({
        email: membership.user.email,
        tier: membership.tier,
        status: "CANCELED",
        language: membership.user.preferredLang,
      });
    }

    // Kept alive past the response. A loose promise is cut off the moment
    // the response goes out on serverless, so the mirror in Studio quietly
    // stayed stale.
    after(async () => {
      await syncCustomerToSanity(membership.userId);
    });

    // Cancelar ya no cancela un cobro, porque no hay cobro: el Club dejó
    // de tener cuota. Se deja funcionando —nadie debería quedar atrapado
    // en algo que no pidió— pero la respuesta dice las dos cosas que la
    // clienta de verdad quiere saber: que no se le iba a cobrar nada, y
    // que no pierde el nivel que pagó.
    return NextResponse.json({
      success: true,
      keptTier: membership.tier,
      message:
        "Listo. No se te iba a cobrar nada: el Karyana Club ya no tiene cuota. Conservas tu nivel y los puntos que ya tienes.",
    });
  } catch (err: any) {
    console.error("[membership/cancel]", err);
    return NextResponse.json(
      { error: err.message || "Cancellation failed" },
      { status: 500 }
    );
  }
}