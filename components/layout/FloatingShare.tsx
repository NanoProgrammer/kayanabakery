"use client";

import { usePathname } from "next/navigation";
import { MessageCircle, Share2 } from "lucide-react";
import { toast } from "sonner";
import { useLocale } from "@/lib/i18n/locale-provider";

// Pages about one customer, or where a floating button would get in the way
// of paying or signing in. Each entry also covers everything beneath it.
const HIDDEN_ON = [
  "/account",
  "/admin",
  "/studio",
  "/cart",
  "/checkout",
  "/membership/checkout",
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/referral-verify",
];

// The bakery's WhatsApp, in the digits-only form wa.me expects.
const WHATSAPP_NUMBER = "14033833681";

/**
 * Two buttons that follow the visitor around the site: write to the bakery on
 * WhatsApp, or share the current page with a friend.
 */
export function FloatingShare() {
  const { t } = useLocale();
  const pathname = usePathname();

  if (HIDDEN_ON.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return null;
  }

  // Path only: ad tags, referral codes or tokens in the visitor's own query
  // string must not travel with the link. Read on click, so the title is the
  // one of the page on screen.
  function currentPage() {
    return {
      title: document.title,
      url: `${window.location.origin}${window.location.pathname}`,
    };
  }

  function chatOnWhatsApp() {
    // The page goes in the message, so the bakery knows what is being asked
    // about. The customer can edit it before sending.
    const { title, url } = currentPage();
    const text = `${t("common.whatsAppGreeting")}\n${title}\n${url}`;
    window.open(
      `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`,
      "_blank",
      "noopener,noreferrer"
    );
  }

  async function share() {
    const { title, url } = currentPage();
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title, url });
        return;
      } catch (err) {
        // Closing the share sheet is a choice, not a failure.
        if ((err as Error)?.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.success(t("common.linkCopied"));
    } catch {
      toast.error(t("common.copyFailed"));
    }
  }

  const base =
    "flex h-12 min-w-12 items-center justify-center gap-2 rounded-full text-sm font-medium shadow-lg transition-transform hover:scale-105 sm:px-4";

  // Bottom left: toasts and the corner popup use the right. Below the cart
  // drawer and every modal (z-50 and up).
  return (
    <div className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] left-4 z-40 flex flex-col items-start gap-3 print:hidden">
      <button
        type="button"
        onClick={chatOnWhatsApp}
        aria-label={t("common.chatWhatsApp")}
        className={`${base} bg-[#1a7f45] text-white`}
      >
        <MessageCircle className="h-5 w-5" />
        <span className="hidden sm:inline">WhatsApp</span>
      </button>
      <button
        type="button"
        onClick={share}
        aria-label={t("common.sharePage")}
        className={`${base} border border-canela/20 bg-canela text-cream`}
      >
        <Share2 className="h-5 w-5" />
        <span className="hidden sm:inline">{t("common.share")}</span>
      </button>
    </div>
  );
}
