"use client";

import { AdminPermissionGate } from "@/components/admin/ui/admin-permission-gate";
import { OfficialCoverManager } from "@/components/admin/modules/official/official-cover-manager";

/**
 * 2026-11-21: «غلاف الحساب الرسمي» — رفع/قصّ/استبدال/إزالة غلاف صفحة «براتشو الرسمي».
 * الصلاحية في الواجهة: settings.edit (= المدير العام والأدمن، نفس أدوار الخادم officialUpdateProfile).
 * الحماية الفعلية على الخادم (requireStaff)، وقواعد Storage بلا تغيير.
 */
export default function AdminOfficialCoverPage() {
  return (
    <AdminPermissionGate permission="settings.edit" label="غلاف الحساب الرسمي">
      <OfficialCoverManager />
    </AdminPermissionGate>
  );
}
