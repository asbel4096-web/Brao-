import { getDoc } from "@/lib/firebase/admin";
import { DeletionPage } from "./view";

/** Meta sends people here with the code from its deletion request. */
export default async function Page({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const { code } = await searchParams;
  const d = typeof code === "string" && /^[A-Za-z0-9]{8,40}$/.test(code) ? await getDoc<{ type: string; status: string }>("logs", `deletion_${code}`) : null;
  return <DeletionPage code={code ? String(code).slice(0, 40) : null} status={d?.type === "deletion" ? d.status : null} />;
}
