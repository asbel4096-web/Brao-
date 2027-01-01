import type { Metadata } from "next";
import { ShopsDirectory } from "@/components/parts-stores/directory";
import { PartsGate } from "@/components/parts-stores/ui";
import { partsStoresOpen, shopsMetadata } from "@/lib/parts-stores/server";

export const revalidate = 300;

export const generateMetadata = async (): Promise<Metadata> => shopsMetadata(await partsStoresOpen());

export default async function Page() {
  return <PartsGate open={await partsStoresOpen()}><ShopsDirectory /></PartsGate>;
}
