import type { Metadata } from "next";
import { cache } from "react";
import { ShopPage } from "@/components/parts-stores/store-page";
import { PartsGate } from "@/components/parts-stores/ui";
import { publicShop, shopMetadata } from "@/lib/parts-stores/server";

type Params = { params: { uid: string } };
export const revalidate = 300;
export const generateStaticParams = () => [];
const read = cache(publicShop);

export const generateMetadata = async ({ params }: Params): Promise<Metadata> => shopMetadata(await read(params.uid));

export default async function Page({ params }: Params) {
  const initial = await read(params.uid);
  return <PartsGate open={!!initial}><ShopPage uid={params.uid} initial={initial} /></PartsGate>;
}
