import { AdminPermissionGate } from "@/components/admin/ui/admin-permission-gate";
import { ReviewQueue } from "@/components/real-estate/lists";

export default function Page() {
  return (
    <AdminPermissionGate permission="listings.approve" label="مراجعة العقارات">
      <ReviewQueue />
    </AdminPermissionGate>
  );
}
