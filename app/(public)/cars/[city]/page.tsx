import { GroupPage, groupMetadata } from "@/components/seo/group-pages";

/** Built on the first visit and refreshed every ten minutes. An unknown city is a 404. */
export const revalidate = 600;
export const generateStaticParams = () => [];

interface Props {
  params: { city: string };
}
export const generateMetadata = ({ params }: Props) => groupMetadata("vehicles", params.city);

export default function Page({ params }: Props) {
  return <GroupPage group="vehicles" city={params.city} />;
}
