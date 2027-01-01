import { collection, doc, limit, onSnapshot, orderBy, query, serverTimestamp, updateDoc, where, type Unsubscribe } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { parseAppointment, type Appointment } from "./core";

/** The newest requests to this seller, live; the same query as the app. */
export const watchAppointments = (uid: string, cb: (a: Appointment[]) => void, onErr: () => void): Unsubscribe =>
  onSnapshot(query(collection(db, "appointments"), where("dealerId", "==", uid), orderBy("createdAt", "desc"), limit(200)),
    (s) => cb(s.docs.map((d) => parseAppointment(d.id, d.data()))), onErr);

export const setAppointment = (id: string, patch: { status: string; proposedDate?: Date }): Promise<void> =>
  updateDoc(doc(db, "appointments", id), { ...patch, updatedAt: serverTimestamp() });
