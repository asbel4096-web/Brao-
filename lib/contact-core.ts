/**
 * Seller phone and WhatsApp numbers live in a contact document that only signed-in people can read,
 * apart from the public listing, post, story or Friday Market item with the same id. While older apps
 * are in use the public document still holds the numbers too; they are the fallback here. Pure code.
 */
import { normalizeLibyanPhone } from "./utils";

export type ContactKind = "listing" | "post" | "story" | "friday";
export type Contact = { phone: string; whatsapp: string };
/** The numbers as a public document holds them: text, an old numeric value, or nothing. */
export type PublicNumbers = { phone?: unknown; whatsapp?: unknown };
type Read = () => Promise<PublicNumbers | null>;

export const CONTACT_COLLECTIONS: Record<ContactKind, string> = {
  listing: "listingContacts",
  post: "postContacts",
  story: "storyContacts",
  friday: "fridayMarketContacts",
};

const text = (v: unknown) => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");
const toContact = (d: PublicNumbers): Contact => ({ phone: text(d.phone), whatsapp: text(d.whatsapp) });
const isEmpty = (c: Contact) => !c.phone && !c.whatsapp;

/** `read` returns null when there is no contact document. Any other failure is thrown: it is not "no number". */
export async function resolveContact(signedIn: boolean, read: Read, fallback: PublicNumbers): Promise<Contact> {
  if (!signedIn) return { phone: "", whatsapp: "" };
  const known = toContact(fallback);
  try {
    const stored = await read();
    return stored ? toContact(stored) : known;
  } catch (e) {
    // Refused, for example by an older set of rules: the public number still works while it is there.
    if ((e as { code?: string })?.code === "permission-denied" && !isEmpty(known)) return known;
    throw e;
  }
}

/** For the owner's edit form: what they saved last is in the public document until the server moves it. */
export async function resolveOwnContact(read: Read, saved: PublicNumbers): Promise<Contact> {
  const known = toContact(saved);
  return isEmpty(known) ? resolveContact(true, read, saved) : known;
}

/** A post has one contact number, whichever field it is in. Elsewhere a WhatsApp-only number is not for calls. */
export const callHref = (c: Contact, kind?: ContactKind) => {
  const number = c.phone || (kind === "post" ? c.whatsapp : "");
  return number ? `tel:${number}` : "";
};
export const whatsappHref = (c: Contact) => {
  const digits = normalizeLibyanPhone(c.whatsapp || c.phone);
  return digits ? `https://wa.me/${digits}` : "";
};

/** App stories keep the numbers at the top of the document; stories made on the website before stage 2, in payload. */
export function storyNumbers(d: PublicNumbers & { payload?: PublicNumbers | null }): PublicNumbers {
  const from = text(d.phone) || text(d.whatsapp) ? d : d.payload;
  return { phone: from?.phone, whatsapp: from?.whatsapp };
}

/** A lost connection can leave a Firestore read waiting for minutes; a tap on Call needs an answer. */
export const withTimeout = <T>(read: () => Promise<T>, ms: number) => (): Promise<T> => {
  let timer: ReturnType<typeof setTimeout>;
  const limit = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("timeout")), ms); });
  return Promise.race([read(), limit]).finally(() => clearTimeout(timer));
};

/** What a tap on Call or WhatsApp leads to. Null when the person went to another page while the number loaded. */
export async function tapResult(
  load: () => Promise<Contact>,
  kind: ContactKind,
  channel: "phone" | "whatsapp",
  page: () => string,
): Promise<{ href: string } | { notice: "failed" | "none" } | null> {
  const from = page();
  const contact = await load().catch(() => null);
  if (page() !== from) return null;
  if (!contact) return { notice: "failed" };
  const href = channel === "phone" ? callHref(contact, kind) : whatsappHref(contact);
  return href ? { href } : { notice: "none" };
}

/** The reads that succeeded. Throws only when every one failed. */
export async function loadedOnly<T>(reads: Promise<T>[]): Promise<T[]> {
  const done = await Promise.allSettled(reads);
  const ok = done.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
  const failed = done.find((r) => r.status === "rejected");
  if (failed?.status === "rejected" && !ok.length) throw failed.reason;
  return ok;
}

/** WhatsApp after an edit. `sent` is undefined when the form has no such field: the saved number stays, or follows the phone if they were the same. */
export function editedWhatsapp(saved: Contact, phone: string, sent: string | undefined): string {
  if (sent !== undefined) return sent;
  const same = (a: string, b: string) => normalizeLibyanPhone(a) === normalizeLibyanPhone(b);
  return saved.whatsapp && same(saved.whatsapp, saved.phone) && !same(phone, saved.phone) ? phone : saved.whatsapp;
}
