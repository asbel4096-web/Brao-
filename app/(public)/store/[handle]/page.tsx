import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DealerPage, dealerMetadata } from "@/components/seo/dealer-page";
import { StoreByHandle } from "@/components/trader/store-by-handle";
import { uidOfHandle } from "@/lib/seo-server";
import { normalizeHandle } from "@/lib/storefront/core";

/** bratshocar.com/@{handle} (next.config rewrite). Its canonical address is /@{handle}, not /store/... */
export const dynamic = "force-dynamic";

interface Props {
  params: { handle: string };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const uid = await uidOfHandle(params.handle);
  if (uid === null) notFound();
  return uid ? dealerMetadata(uid) : { title: "معرض سيارات" };
}

export default async function StorePage({ params }: Props) {
  const uid = await uidOfHandle(params.handle);
  if (uid === null) notFound();
  return uid ? <DealerPage uid={uid} handle={normalizeHandle(params.handle) ?? undefined} /> : <StoreByHandle />;
}
