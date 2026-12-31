"use client";

import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "./firebase";
import { CONTACT_COLLECTIONS, resolveContact, resolveOwnContact, withTimeout, type Contact, type ContactKind, type PublicNumbers } from "./contact-core";

const reader = (kind: ContactKind, id: string) => withTimeout(async () => {
  const snap = await getDoc(doc(db, CONTACT_COLLECTIONS[kind], id));
  return snap.exists() ? (snap.data() as PublicNumbers) : null;
}, 8000);

/** The seller's numbers. Signed out: empty, without a request. Throws when they could not be read. */
export const loadContact = (kind: ContactKind, id: string, fallback: PublicNumbers): Promise<Contact> =>
  resolveContact(!!auth.currentUser, reader(kind, id), fallback);

/** The numbers to fill an owner's edit form with. */
export const loadOwnContact = (kind: ContactKind, id: string, saved: PublicNumbers): Promise<Contact> =>
  resolveOwnContact(reader(kind, id), saved);
