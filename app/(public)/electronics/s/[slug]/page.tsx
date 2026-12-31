import type { Metadata } from "next";
import { cache } from "react";
import { StoreLinkPage } from "@/components/electronics/stores";
import { ElectronicsGate } from "@/components/electronics/ui";
import { publicStoreOfSlug, storeMetadata } from "@/lib/electronics/server";

type Params = { params: { slug: string } };
/** The address printed on QR codes. */
export const revalidate = 300;
export const generateStaticParams = () => [];
const read = cache(publicStoreOfSlug);

export const generateMetadata = async ({ params }: Params): Promise<Metadata> => storeMetadata(await read(params.slug.toLowerCase()));

export default async function Page({ params }: Params) {
  const slug = params.slug.toLowerCase();
  const initial = await read(slug);
  return <ElectronicsGate open={!!initial}><StoreLinkPage slug={slug} initial={initial} /></ElectronicsGate>;
}
