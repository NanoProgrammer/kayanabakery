import { auth } from "@/lib/auth/auth";
import { prisma } from "@/lib/prisma";
import { CheckoutForm } from "@/components/checkout/CheckoutForm";
import { clubTierOf } from "@/lib/loyalty/engine";

export const metadata = { title: "Checkout" };

export default async function CheckoutPage() {
  const session = await auth();
  const userId = (session?.user as any)?.id;

  let user: any = null;
  let addresses: any[] = [];

  if (userId) {
    [user, addresses] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          pointsBalance: true,
          orders: {
            where: {
              fulfillmentType: "DELIVERY",
              status: { not: "CANCELLED" },
            },
            select: { id: true },
            take: 1,
          },
          membership: { select: { tier: true, status: true, endsAt: true } },
        },
      }),
      prisma.address.findMany({
        where: { userId },
        orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
      }),
    ]);
  }

  // El mismo nivel que cobra /api/checkout. Con otra regla aquí, la página
  // bloqueaba el carrito de alguien a quien el servidor sí le vendía.
  const tier = user ? await clubTierOf(user.id, user.membership) : "BASICO";

  return (
    <CheckoutForm
      user={
        user
          ? {
              id: user.id,
              name: user.name,
              email: user.email,
              phone: user.phone,
              pointsBalance: user.pointsBalance ?? 0,
              tier,
              hasUsedFirstFreeDelivery: (user.orders?.length ?? 0) > 0,
            }
          : null
      }
      addresses={addresses ?? []}
    />
  );
}