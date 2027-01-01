"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, MessagesSquare, Phone } from "lucide-react";
import { Bar, WhatsApp } from "@/components/electronics/contact";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { useMember } from "@/hooks/electronics/use-electronics";
import { readAccount } from "@/lib/electronics/client";
import { openDirectChat } from "@/lib/part-requests/client";
import { openPartChat, record } from "@/lib/parts-stores/client";
import type { PartsItem, PartsShop } from "@/lib/parts-stores/core";
import { whatsappDigits } from "@/lib/real-estate/core";

/** Chat, call and WhatsApp of a shop, about `item` when given. The phone of a shop is for everyone. */
export function ShopContact({ shop: s, item }: { shop: PartsShop; item?: PartsItem }) {
  const router = useRouter();
  const { user, profile } = useAuth();
  const toast = useToast();
  const member = useMember();
  const [opening, setOpening] = useState(false);
  const count = (event: "phone" | "whatsapp" | "chat") => record(event, item ? { itemId: item.id } : { storeId: s.uid });
  const digits = whatsappDigits(s.whatsapp);
  const chat = async () => {
    if (!user || opening) return;
    setOpening(true);
    try {
      const account = await readAccount(s.uid);
      if (!account.allowMessages) {
        toast.warning("هذا المحل لا يستقبل رسائل حالياً");
        return setOpening(false);
      }
      const me = { uid: user.uid, name: profile?.businessName || profile?.name || user.displayName || "", photo: profile?.photoURL || user.photoURL || "" };
      const id = item ? await openPartChat(me, { uid: s.uid, name: s.name, photo: s.logo || account.photo }, item) : await openDirectChat(user.uid, s.uid);
      count("chat");
      router.push(`/messages/${id}`);
    } catch {
      toast.error("تعذّر فتح المحادثة. تحقّق من اتصالك ثم حاول مجدداً.");
      setOpening(false);
    }
  };
  return (
    <Bar>
      <button type="button" onClick={() => member(() => void chat())} disabled={opening} className="btn-primary">
        {opening ? <Loader2 size={18} className="animate-spin" /> : <MessagesSquare size={18} />} مراسلة
      </button>
      {s.phone && <a href={`tel:${s.phone}`} onClick={() => count("phone")} className="btn-secondary"><Phone size={18} /> اتصال</a>}
      {digits && <WhatsApp digits={digits} onClick={() => count("whatsapp")} />}
    </Bar>
  );
}
