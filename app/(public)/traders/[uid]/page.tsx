import { DealerPage, dealerMetadata } from "@/components/seo/dealer-page";

export const dynamic = "force-dynamic";

interface Props {
  params: { uid: string };
}
export const generateMetadata = ({ params }: Props) => dealerMetadata(params.uid);

export default function TraderPage({ params }: Props) {
  return <DealerPage uid={params.uid} />;
}
