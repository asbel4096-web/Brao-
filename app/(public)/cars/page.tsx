import { GroupPage, groupMetadata } from "@/components/seo/group-pages";

export const revalidate = 600;
export const generateMetadata = () => groupMetadata("vehicles");

export default function Page() {
  return <GroupPage group="vehicles" />;
}
