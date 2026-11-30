"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Package,
  UserPlus,
  Truck,
  Crown,
  Users,
  Coins,
  Gift,
  Boxes,
} from "lucide-react";
import { cn } from "@/lib/utils";

export function AdminNav() {
  const pathname = usePathname();

  const items = [
    { href: "/admin/orders", icon: Package, label: "Orders" },
    { href: "/admin/ambassadors", icon: UserPlus, label: "Ambassador apps" },
    { href: "/admin/deliveries", icon: Truck, label: "Deliveries" },
    { href: "/admin/memberships", icon: Crown, label: "Memberships" },
    { href: "/admin/members", icon: Users, label: "Customers" },
    { href: "/admin/credits", icon: Coins, label: "Credit Policy" },
    { href: "/admin/referrals", icon: Users, label: "Referral renewals" },
    { href: "/admin/discover-bread", icon: Gift, label: "Cupones DESCUBREPAN" },
    { href: "/admin/inventario", icon: Boxes, label: "Inventario / pickup hoy" },
    { href: "/admin/klc", icon: Crown, label: "Karyana Loyalty Club" },
  ];

  return (
    <nav className="space-y-1">
      {items.map((item) => {
        const active = pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex items-center gap-3 rounded-2xl px-4 py-2.5 text-sm transition-colors",
              active
                ? "bg-canela-dark text-cream"
                : "text-ink-soft hover:bg-canela-light hover:text-ink"
            )}
          >
            <item.icon className="h-4 w-4" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
