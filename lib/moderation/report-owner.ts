/**
 * Whose content a report is about: the account that «حظر صاحب المحتوى» bans.
 * The reporter writes every field of a report, so the content itself says who owns it. `targetMeta.ownerId` is only
 * used where there is nothing better: car listings and comments that are gone, and community posts.
 */
export async function getTargetOwner(fs: any, report: any): Promise<string | null> {
  if (report.targetType === "real_estate") {
    if (!report.propertyId) return report.targetUserId || null;
    const snap = await fs.collection("real_estate_listings").doc(report.propertyId).get();
    return snap.data()?.ownerId || null;
  }
  if (report.targetType === "user") return report.targetId || null;

  const named = report.targetMeta?.ownerId || null;
  if (report.targetType === "listing") {
    const snap = await fs.collection("listings").doc(report.targetId).get();
    return snap.data()?.ownerId || named;
  }
  if (report.targetType === "comment") {
    const parentId = report.targetMeta?.parentListingId;
    if (!parentId) return named;
    const snap = await fs.collection("listings").doc(parentId).collection("comments").doc(report.targetId).get();
    return snap.data()?.userId || snap.data()?.authorId || named;
  }
  return named;
}
