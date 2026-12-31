import { Tajawal } from "next/font/google";

/** The font of the electronics pages and of their block on the home page. Not preloaded: the section can be closed. */
export const tajawal = Tajawal({ subsets: ["arabic", "latin"], weight: ["400", "500", "700", "800", "900"], display: "swap", preload: false });
