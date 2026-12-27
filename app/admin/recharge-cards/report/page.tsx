import type { Metadata } from "next";
import { FinanceGate } from "@/components/admin/modules/finance/finance-gate";
import { RechargeReport } from "@/components/admin/modules/recharge/report";
import { filtersFromQuery } from "@/lib/wallet/recharge-admin";
import "./print.css";

// Also the file name that browsers suggest for the PDF.
export const metadata: Metadata = { title: "تقرير بطاقات الشحن" };

/** The printed report of /admin/recharge-cards. Its address holds the filters and nothing else. */
export default function RechargeReportPage({ searchParams }: { searchParams: Record<string, string | string[] | undefined> }) {
  return (
    <FinanceGate>
      <RechargeReport filters={filtersFromQuery(searchParams)} />
    </FinanceGate>
  );
}
