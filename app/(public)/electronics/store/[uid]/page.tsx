import type { Metadata } from "next";
import { cache } from "react";
import { StorePage } from "@/components/electronics/stores";
import { ElectronicsGate } from "@/components/electronics/ui";
import { publicStore, storeMetadata } from "@/lib/electronics/server";

type Params = { params: { uid: string } };
export const revalidate = 300;
export const generateStaticParams = () => [];
const read = cache(publicStore);

export const generateMetadata = async ({ params }: Params): Promise<Metadata> => storeMetadata(await read(params.uid));

export default async function Page({ params }: Params) {
  const initial = await read(params.uid);
  return <ElectronicsGate open={!!initial}><StorePage uid={params.uid} initial={initial} /></ElectronicsGate>;
}
