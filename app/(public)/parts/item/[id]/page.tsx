import type { Metadata } from "next";
import { cache } from "react";
import { PartPage } from "@/components/parts-stores/item-page";
import { PartsGate } from "@/components/parts-stores/ui";
import { partMetadata, publicPart } from "@/lib/parts-stores/server";

type Params = { params: { id: string } };
export const revalidate = 300;
export const generateStaticParams = () => [];
const read = cache(publicPart);

export const generateMetadata = async ({ params }: Params): Promise<Metadata> => partMetadata(await read(params.id));

export default async function Page({ params }: Params) {
  const initial = await read(params.id);
  return <PartsGate open={!!initial}><PartPage id={params.id} initial={initial} /></PartsGate>;
}
