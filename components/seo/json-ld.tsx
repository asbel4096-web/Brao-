import { ldJson } from "@/lib/seo-market";

export function JsonLd({ data }: { data: (Record<string, unknown> | null)[] }) {
  return <>{data.filter((d) => d !== null).map((d, i) => <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(d!) }} />)}</>;
}
