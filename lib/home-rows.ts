import { resolveCategorySlug } from "./categories";

const isCars = (g: { name: string }) => resolveCategorySlug(g.name) === "cars";

/** صف «أحدث السيارات» يظهر أعلى الرئيسية، وبقية الفئات في مكانها أسفلها. */
export const rowsAtTop = <T extends { name: string }>(groups: T[]) => groups.filter(isCars);
export const rowsBelow = <T extends { name: string }>(groups: T[]) => groups.filter((g) => !isCars(g));
