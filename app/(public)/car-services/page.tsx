import { GroupPage, groupMetadata } from "@/components/seo/group-pages";

export const revalidate = 600;
export const generateMetadata = () => groupMetadata("services");

export default function Page() {
  return <GroupPage group="services" />;
}
