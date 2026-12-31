/** Residential projects: reads and server calls. Projects are written only by functions/src/realEstate/projects.ts. */
import { collection, doc, getDocs, limit, onSnapshot, orderBy, query, where, type QueryConstraint, type QuerySnapshot, type Unsubscribe } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { call, COUNTRY, pageOf, PropertyCallError, refused, uploadImage, type Cursor, type SendProgress } from "./client";
import type { Doc, ReviewDecision } from "./core";
import { isProjectListed, parseProject, PROJECT_LIMITS, type PropertyProject } from "./projects";

const NAME = "real_estate_projects";
const parse = (d: { id: string; data(): unknown }) => parseProject(d.id, d.data() as Doc);
/** Sorted here, so queries on the company need no index of their own. */
const newest = (s: QuerySnapshot) => s.docs.map(parse).sort((a, b) => (b.createdAt ?? Infinity) - (a.createdAt ?? Infinity));

export function fetchProjects(filter: { city: string | null; stage: string | null }, cursor: Cursor) {
  const c: QueryConstraint[] = [where("countryCode", "==", COUNTRY), where("status", "==", "approved")];
  if (filter.city) c.push(where("city", "==", filter.city));
  if (filter.stage) c.push(where("stage", "==", filter.stage));
  return pageOf(NAME, parse, [...c, orderBy("publishedAt", "desc")], cursor);
}
/** For reviewers: oldest first. */
export const fetchProjectsByStatus = (status: string, cursor: Cursor) =>
  pageOf(NAME, parse, [where("status", "==", status), orderBy("createdAt", "asc")], cursor);

/** Null when it is hidden from this account or does not exist. */
export const watchProject = (id: string, cb: (p: PropertyProject | null) => void, onErr: () => void): Unsubscribe =>
  onSnapshot(doc(db, NAME, id), (d) => cb(d.exists() ? parse(d) : null), (e) => (refused(e) ? cb(null) : onErr()));
/** In every status, newest first, without those the company deleted. */
export const watchMyProjects = (uid: string, cb: (list: PropertyProject[]) => void, onErr: () => void): Unsubscribe =>
  onSnapshot(query(collection(db, NAME), where("ownerId", "==", uid), limit(200)), (s) => cb(newest(s).filter(isProjectListed)), onErr);
/** The published ones of a company. */
export const fetchCompanyProjects = async (uid: string) =>
  newest(await getDocs(query(collection(db, NAME), where("ownerId", "==", uid), where("status", "==", "approved"), limit(PROJECT_LIMITS.maxActive))));

/**
 * Uploads the new photos of a form (`files`: key → file), then hands it to the server; `uploaded` keeps the links, so a retry
 * uploads only what is missing. Returns the status the project has now.
 */
export async function saveProject(
  uid: string, projectId: string, fields: Doc, images: string[], files: Record<string, File>, uploaded: Record<string, string>,
  onProgress: (p: SendProgress) => void,
): Promise<string> {
  const parts = images.length + 1;
  try {
    for (const [i, key] of images.entries()) {
      onProgress({ label: `رفع الصورة ${i + 1} من ${images.length}`, fraction: i / parts });
      if (files[key]) uploaded[key] ??= await uploadImage(uid, files[key]);
    }
    onProgress({ label: "إرسال المشروع", fraction: images.length / parts });
    const project = { ...fields, images: images.map((k) => uploaded[k] ?? k), countryCode: COUNTRY };
    return String((await call("saveRealEstateProject", { projectId, project })).status);
  } catch (e) {
    if (!(e instanceof PropertyCallError)) throw new PropertyCallError("تعذّر رفع الملفات. تحقّق من اتصالك ثم حاول مجدداً.");
    // Refused photos must not be sent again with the same links.
    if (e.fields.images) for (const k of Object.keys(uploaded)) delete uploaded[k];
    throw e;
  }
}
export const projectAction = (projectId: string, action: string) => call("realEstateProjectAction", { projectId, action });
/** Makes an own listing a unit of an own project; null takes it out. */
export const setListingProject = (listingId: string, projectId: string | null) => call("setRealEstateListingProject", { listingId, projectId });
export const reviewProject = (p: PropertyProject, decision: ReviewDecision, o: { reasonCode?: string; note?: string; reportId?: string | null } = {}) =>
  call("reviewRealEstateProject", {
    projectId: p.id, revision: p.revision, decision, reasonCode: o.reasonCode ?? "", note: o.note ?? "", ...(o.reportId ? { reportId: o.reportId } : {}),
  });
