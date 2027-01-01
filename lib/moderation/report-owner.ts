import { REPORT_TARGETS } from "../electronics/core";
import { REPORT_TARGETS as PARTS } from "../parts-stores/core";

/** Where the content of a report lives. The document's `ownerId` is its owner. */
const OWNED: Record<string, string> = { listing: "listings", fridayMarket: "fridayMarket" };

/**
 * Whose content a report is about: the account that «حظر صاحب المحتوى» bans.
 * The reporter writes every field of a report, so only the content itself says who owns it (`targetMeta.ownerId` is
 * never used). When it is gone, nobody is named: staff can still ban an account from its own page. The app does the same.
 */
export async function getTargetOwner(fs: any, report: any): Promise<string | null> {
  const { targetType, targetId } = report;
  if (targetType === "user") return targetId || null;
  if (targetType === "real_estate") {
    if (!report.propertyId) return report.targetUserId || null;
    const snap = await fs.collection("real_estate_listings").doc(report.propertyId).get();
    return snap.data()?.ownerId || null;
  }
  if (targetType === REPORT_TARGETS.store || targetType === PARTS.store) return report.targetUserId || null; // a store's page is its owner's account
  if (targetType === REPORT_TARGETS.listing) {
    if (!report.electronicsId) return null;
    return (await fs.collection("electronics").doc(report.electronicsId).get()).data()?.ownerId || null;
  }
  if (targetType === PARTS.item) {
    if (!report.partsItemId) return null;
    return (await fs.collection("partsItems").doc(report.partsItemId).get()).data()?.ownerId || null;
  }
  if (!targetId) return null;
  if (targetType === "comment") {
    const parentId = report.targetMeta?.parentListingId;
    if (!parentId) return null;
    const snap = await fs.collection("listings").doc(parentId).collection("comments").doc(targetId).get();
    return snap.data()?.userId || snap.data()?.authorId || null;
  }
  const collection = Object.prototype.hasOwnProperty.call(OWNED, targetType) ? OWNED[targetType] : null;
  if (!collection) return null;
  return (await fs.collection(collection).doc(targetId).get()).data()?.ownerId || null;
}
