import { AdminPermissionGate } from "@/components/admin/ui/admin-permission-gate";
import { ReviewQueue } from "@/components/real-estate/lists";

/** Where the notice about an office's documents leads. */
export default function Page() {
  return (
    <AdminPermissionGate permission="listings.approve" label="مراجعة العقارات">
      <ReviewQueue business />
    </AdminPermissionGate>
  );
}
