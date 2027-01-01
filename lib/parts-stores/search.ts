/** Looking for parts: what is asked of the server and the order of the answers. The same as parts_search.dart in the app. Pure code. */
import { COUNTRY, type PartsItem } from "./core";
import { FITS, carKey, itemFit, latinDigits, normalize, type Car, type Fit } from "./fit";

export const PAGE = 24;
/** How many parts are read before they are put in order, where the server cannot do it. */
const WINDOW = 200;

/* ------------------------------ words: as in functions/src/partsStores/core.ts ------------------------------ */
/** Words without «ال»: «الفرامل» and «فرامل» are one. */
const wordsIn = (s: string) => normalize(s).split(" ").filter(Boolean).map((w) => (/^ال.{3,}/.test(w) ? w.slice(2) : w));
const asNumber = (q: string) => latinDigits(q).toLowerCase().replace(/[^\p{L}\p{N}]/gu, "").slice(0, 24);

/** For array-contains-any: the longest word, and the whole text read as a part number. */
export function searchKeys(q: string): string[] {
  const longest = wordsIn(q).reduce((best, w) => (w.length > best.length ? w : best), "").slice(0, 12);
  const number = /[0-9]/.test(latinDigits(q)) ? asNumber(q) : "";
  return [...new Set([longest.length >= 2 ? longest : "", number.length >= 3 ? number : ""].filter(Boolean))];
}
/** Does a part that has these words answer the whole text? */
export function matchesText(words: readonly string[], q: string): boolean {
  const asked = wordsIn(q).filter((w) => w.length >= 2).map((w) => w.slice(0, 12)), number = asNumber(q);
  return (asked.length > 0 && asked.every((w) => words.includes(w))) || (number.length >= 3 && words.includes(number));
}

/* ------------------------------ questions ------------------------------ */
/** What a buyer looks for. `storeUid` null = in every shop. */
export interface Query { storeUid: string | null; text: string; car: Car | null; categoryId: string | null }
/** Every shop together is too much without words or a car. */
export const isEnough = (q: Query) => q.storeUid !== null || q.car !== null || searchKeys(q.text).length > 0;

/** One question about parts that are shown. Only one of `words`, `fit` and `noCar`. */
export interface Ask { storeUid: string | null; categoryId: string | null; words?: string[]; fit?: string; noCar?: boolean }
export type Where = [field: string, op: "==" | "array-contains" | "array-contains-any", value: unknown];
export const questionOf = (a: Ask): Where[] => [
  ["shown", "==", true],
  a.storeUid === null ? ["countryCode", "==", COUNTRY] : ["ownerId", "==", a.storeUid],
  ...(a.categoryId ? [["categoryId", "==", a.categoryId] as Where] : []),
  ...(a.words?.length ? [["words", "array-contains-any", a.words] as Where] : []),
  ...(a.fit ? [["fits", "array-contains", a.fit] as Where] : []),
  ...(a.noCar ? [["noCar", "==", true] as Where] : []),
];

/** `read`: how many documents were read for it, also those this version cannot show. */
export interface PartsPage { items: PartsItem[]; read: number; cursor: unknown; more: boolean }
export type Read = (a: Ask, cursor: unknown) => Promise<PartsPage>;
/** `fit` is null when no car was chosen. */
export interface Hit { item: PartsItem; fit: Fit | null }

/**
 * The parts for a buyer, page after page: in stock first; inside it sure, partly, not known; then newest. Parts of other
 * cars are left out. A page is full or the last one, and nothing comes twice. After a failed read, `next` goes on.
 */
export class PartsSearch {
  done = false;
  private readonly given = new Set<string>();
  private readonly shops = new Map<string, boolean>();
  private waiting: Hit[] = [];
  private hits: AsyncGenerator<Hit> | null = null;
  constructor(
    private readonly read: Read, private readonly visible: (uid: string) => Promise<boolean>, private readonly query: Query,
    readonly size = PAGE, private readonly keep: (i: PartsItem) => boolean = () => true,
  ) {}

  async next(): Promise<Hit[]> {
    const hits = (this.hits ??= this.all());
    try {
      while (this.waiting.length < this.size) {
        const n = await hits.next();
        if (n.done) {
          this.done = true;
          break;
        }
        this.waiting.push(n.value);
      }
    } catch (e) {
      this.hits = null; // what was given is remembered, so the new reading goes on after it
      throw e;
    }
    const page = this.waiting;
    this.waiting = [];
    return page;
  }

  private async *all(): AsyncGenerator<Hit> {
    const { storeUid, categoryId, car, text } = this.query;
    const words = searchKeys(text);
    const ask = (more: Partial<Ask> = {}): Ask => ({ storeUid, categoryId, words, ...more });
    const key = car && carKey(car);
    const feeds = !car?.brandId || words.length
      ? [new PartsFeed(this.read, ask(), car?.brandId ? WINDOW : 1)]
      : [
        ...(key ? [new PartsFeed(this.read, ask({ fit: key }), 1)] : []),
        new PartsFeed(this.read, ask({ fit: `b:${car.brandId}` }), WINDOW),
        new PartsFeed(this.read, ask({ noCar: true }), 1),
      ];
    for (const inStock of [true, false]) {
      for (const feed of feeds) {
        for (let items = await feed.take(inStock); items.length; items = await feed.take(inStock)) {
          const hits = items
            .filter((i) => !this.given.has(i.id) && (!words.length || matchesText(i.words, text)) && this.keep(i))
            .map((item) => ({ item, fit: car && itemFit(item, car) }))
            .filter((h) => h.fit !== "mismatch");
          if (storeUid === null) await this.readShops(hits);
          for (const level of [null, ...FITS]) {
            for (const h of hits) {
              if (h.fit !== level || this.given.has(h.item.id) || (storeUid === null && !this.shops.get(h.item.ownerId))) continue;
              this.given.add(h.item.id);
              yield h;
            }
          }
        }
      }
    }
  }

  /** A stopped shop disappears at once; its parts are marked a little later. */
  private async readShops(hits: Hit[]): Promise<void> {
    const unknown = [...new Set(hits.map((h) => h.item.ownerId))].filter((uid) => !this.shops.has(uid));
    await Promise.all(unknown.map(async (uid) => this.shops.set(uid, await this.visible(uid))));
  }
}

/** The answers to one question, in the order of the server: in stock first. `window`: how many are read before they are handed over. */
class PartsFeed {
  private ready: PartsItem[] = [];
  private cursor: unknown = null;
  private more = true;
  constructor(private readonly read: Read, private readonly ask: Ask, private readonly window: number) {}

  /** The next ones, all in stock or all sold out as asked; empty when there are no more such. */
  async take(inStock: boolean): Promise<PartsItem[]> {
    const out: PartsItem[] = [];
    let read = 0;
    for (;;) {
      while (this.ready.length && (this.ready[0].inStock || !inStock) && out.length < Math.max(this.window, PAGE)) out.push(this.ready.shift() as PartsItem);
      if (this.ready.length || !this.more || (out.length && read >= this.window)) return out;
      const page = await this.read(this.ask, this.cursor);
      this.cursor = page.cursor;
      this.more = page.more;
      read += page.read;
      this.ready.push(...page.items);
    }
  }
}
