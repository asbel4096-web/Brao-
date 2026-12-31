import { Suspense } from "react";
import { ElectronicsAdmin } from "@/components/electronics/admin/dashboard";
import { Loading } from "@/components/electronics/ui";

export default function Page() {
  return <Suspense fallback={<Loading />}><ElectronicsAdmin /></Suspense>;
}
