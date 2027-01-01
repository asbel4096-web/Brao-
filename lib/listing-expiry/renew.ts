import { doc, serverTimestamp, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";

/** «تجديد», as the app writes it; the server (onListingExpiryWrite) restarts the 60 days and republishes an expired listing. */
export const renewListing = (id: string): Promise<void> =>
  updateDoc(doc(db, "listings", id), { renewedAt: serverTimestamp(), updatedAt: serverTimestamp() });
