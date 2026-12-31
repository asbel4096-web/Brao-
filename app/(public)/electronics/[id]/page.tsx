import type { Metadata } from "next";
import { cache } from "react";
import { ProductDetails } from "@/components/electronics/details";
import { ElectronicsGate } from "@/components/electronics/ui";
import { listingMetadata, publicListing } from "@/lib/electronics/server";

type Params = { params: { id: string } };
/** One read for everyone in five minutes. The browser then follows the live listing. */
export const revalidate = 300;
export const generateStaticParams = () => [];
const read = cache(publicListing);

export const generateMetadata = async ({ params }: Params): Promise<Metadata> => listingMetadata(await read(params.id));

export default async function Page({ params }: Params) {
  const initial = await read(params.id);
  return <ElectronicsGate open={!!initial}><ProductDetails id={params.id} initial={initial} /></ElectronicsGate>;
}
