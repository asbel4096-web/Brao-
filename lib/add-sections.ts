/** The forms the "add a listing" button can open. The app asks the same question with the same words. */
export type AddSectionId = "main" | "real_estate" | "electronics";

export interface AddSection {
  id: AddSectionId;
  title: string;
  hint: string;
  href: string;
}

const MAIN: AddSection = { id: "main", title: "سيارة أو قطعة أو خدمة", hint: "مركبات ومعدات وقطع غيار وخدمات", href: "/add-listing" };
/** Sections with a switch; the id is the name of the switch. */
const SWITCHED: AddSection[] = [
  { id: "real_estate", title: "عقار", hint: "للبيع أو للإيجار", href: "/real-estate/add" },
  { id: "electronics", title: "جهاز إلكتروني", hint: "هواتف وحواسيب وأجهزة منزلية وملحقاتها", href: "/electronics/add" },
];

export const addSections = (isOpen: (flag: AddSectionId) => boolean): AddSection[] => [MAIN, ...SWITCHED.filter((s) => isOpen(s.id))];
