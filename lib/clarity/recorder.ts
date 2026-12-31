import { contactEvent, hasPhone, isRecordable, redactLink, sectionEvent, type ClarityEvent } from "./policy";

/**
 * يشغّل Clarity على الصفحات العامة فقط ويوقفه قبل دخول أي صفحة أخرى.
 *
 * لماذا لا يكفي وسم Clarity وحده: بعد كل تنقّل يعيد Clarity تشغيل نفسه خلال 250ms على
 * الصفحة الجديدة أياً كانت ويرسل رابطها. لذلك نوقفه *قبل* تغيّر الرابط، ونشغّله نحن بعده
 * إن كانت الصفحة مسموحة.
 */
type ClarityFn = ((...args: unknown[]) => void) & { q?: unknown[]; v?: string };
type ClarityWindow = Window & typeof globalThis & { clarity?: ClarityFn };

/** off: لم يُحمَّل. on: يعمل أو قيد التحميل. held: أوقفناه. */
type State = "off" | "on" | "held";

const RESTART_MS = 250;
const COOKIES = ["_clck", "_clsk"];

export function createRecorder(win: ClarityWindow, projectId: string) {
  let state: State = "off";
  let consented = false;
  let installed = false;
  let timer: number | undefined;
  let pending: ClarityEvent[] = [];
  /** آخر قسم أُرسل حدثه، كي لا يتكرر عند تصفّح القسم نفسه. لكل إعلان مشاهدته. */
  let section: string | null = null;
  let stub: ClarityFn | null = null;
  /** أوامر سُحبت من طابور Clarity لأن الزائر غادر قبل أن يصل سكربته، ومنها أمر التشغيل. */
  let parked: unknown[] = [];

  const here = () => new URL(win.location.href);
  // دخول الصفحة من صفحة خاصة بتحميل كامل: document.referrer يحمل رابطها، وClarity يرسله.
  const referrerSafe = () => {
    const from = win.document.referrer;
    return !from || new URL(from).origin !== win.location.origin || isRecordable(new URL(from));
  };
  /** لم يصل سكربت Clarity بعد، أو حجبه مانع إعلانات: ما زالت دالتنا المؤقتة مكانه. */
  const waiting = () => stub !== null && win.clarity === stub;
  // بطابور فارغ يصل السكربت ولا يبدأ شيئاً.
  const park = () => void parked.push(...(stub?.q?.splice(0) ?? []));
  const unpark = () => {
    const calls = parked.splice(0) as IArguments[];
    // أمر التشغيل أولاً، كما يرتبه وسم Clarity.
    calls.sort((a, b) => Number(b[0] === "start") - Number(a[0] === "start"));
    calls.forEach((call) => win.clarity?.(...call));
  };
  const send = (name: ClarityEvent) => win.clarity?.("event", name);

  function load() {
    const queue: ClarityFn = function () {
      // Clarity يتوقع كائن arguments كما في مقتطفه الرسمي.
      // eslint-disable-next-line prefer-rest-params
      queue.q!.push(arguments);
    };
    queue.q = [];
    stub = win.clarity = queue;
    const script = win.document.createElement("script");
    script.async = true;
    script.src = `https://www.clarity.ms/tag/${projectId}`;
    // الوسم يضيف أمر التشغيل لحظة تنفيذه، فنسحبه إن كان الزائر قد غادر الصفحة العامة.
    script.onload = () => { if (state !== "on") park(); };
    win.document.head.appendChild(script);
    // ad_Storage مرفوض دائماً: تحليل فقط، بلا إعلانات.
    win.clarity("consentv2", { ad_Storage: "denied", analytics_Storage: "granted" });
  }

  function start() {
    timer = undefined;
    // عنوان الصفحة يصل إلى Clarity ظاهراً، وقد يكتب بائع رقمه في عنوان إعلانه.
    if (!consented || !isRecordable(here()) || !referrerSafe() || hasPhone(win.document.title)) return;
    if (state === "off") load();
    else if (state === "held" && parked.length) unpark();
    else if (state === "held") win.clarity?.("start", {}); // {} لا null: null يطلق تحذير «وسم مكرر».
    else return;
    state = "on";
    pending.splice(0).forEach(send);
  }

  function schedule() {
    win.clearTimeout(timer);
    timer = win.setTimeout(start, RESTART_MS);
  }

  /** يعيد false إن كان Clarity معلّقاً لخمول، فلا يمكن إيقافه بأمر. */
  function hold(): boolean {
    win.clearTimeout(timer);
    timer = undefined;
    if (state !== "on") return true;
    if (waiting()) {
      park();
      state = "held";
      return true;
    }
    if (!win.clarity?.v) return false;
    win.clarity("stop");
    state = "held";
    return true;
  }

  function emit(name: ClarityEvent) {
    if (!consented) return;
    if (state === "on") send(name);
    else if (timer !== undefined) pending.push(name);
  }

  /** يُستدعى قبل أن يتغيّر الرابط (أو أول ما يتغيّر في الرجوع). */
  function leaving(target: URL): boolean {
    // البحث النصي يُحسب هنا لأن صفحته نفسها لا تُسجَّل.
    if (target.pathname === "/listings" && target.searchParams.get("q")) emit("search_used");
    pending = [];
    return hold();
  }

  function arrived(stopped: boolean) {
    const url = here();
    if (!isRecordable(url)) {
      section = null;
      // حالة نادرة: تحميل كامل يزيل Clarity قبل أن يرى الصفحة الخاصة.
      if (!stopped) win.location.reload();
      return;
    }
    if (stopped) schedule();
    const next = sectionEvent(url);
    const key = next === "listing_view" ? url.pathname : next;
    if (next && key !== section) emit(next);
    section = key;
  }

  const withoutHash = (url: URL) => url.href.replace(url.hash, "");

  function install() {
    installed = true;
    let current = withoutHash(here());
    for (const method of ["pushState", "replaceState"] as const) {
      const original = win.history[method];
      win.history[method] = function (this: History, data: unknown, unused: string, to?: string | URL | null) {
        const target = to == null ? here() : new URL(to, win.location.href);
        if (!consented || withoutHash(target) === current) {
          original.call(this, data, unused, to);
          current = withoutHash(here());
          return;
        }
        const stopped = leaving(target);
        try {
          original.call(this, data, unused, to);
        } finally {
          current = withoutHash(here());
          arrived(stopped);
        }
      };
    }
    // مرحلة الالتقاط وقبل تحميل Clarity: نسبقه إلى الحدث.
    win.addEventListener("popstate", () => {
      const target = here();
      if (withoutHash(target) === current) return;
      current = withoutHash(target);
      if (consented) arrived(leaving(target));
    }, true);
    win.addEventListener("click", onClick, true);
    win.addEventListener("contextmenu", onClick, true);
  }

  function onClick(event: MouseEvent) {
    if (!consented) return;
    const target = event.composedPath()[0];
    if (!(target instanceof win.Element)) return;
    const link = target.closest("a");
    const href = link?.href;
    if (event.type === "click") {
      const contact = href ? contactEvent(href) : null;
      if (contact) emit(contact);
      const image = target.closest("[data-gallery]") || (target.tagName === "IMG" && link?.pathname.startsWith("/listings/"));
      if (image) emit("listing_image_click");
    }
    const safe = href ? redactLink(href, win.location.origin) : null;
    if (!link || safe === null) return;
    // يغيّر ما يقرؤه JavaScript فقط ولمدة هذا الحدث. المتصفح يفتح الرابط من السمة نفسها.
    Object.defineProperty(link, "href", { configurable: true, get: () => safe });
    win.setTimeout(() => delete (link as { href?: string }).href, 0);
  }

  return {
    emit,
    allow() {
      if (consented) return;
      consented = true;
      if (!installed) install();
      section = null;
      arrived(true);
    },
    /** سحب الموافقة أو دخول حساب إدارة: إيقاف فوري ومسح كوكيز Clarity. */
    revoke() {
      if (!consented) return;
      consented = false;
      pending = [];
      const stopped = hold();
      const parent = win.location.hostname.split(".").slice(-2).join(".");
      for (const name of COOKIES) {
        for (const domain of ["", `; domain=${win.location.hostname}`, `; domain=.${parent}`]) {
          win.document.cookie = `${name}=; Max-Age=0; path=/${domain}`;
        }
      }
      if (!stopped) win.location.reload();
    },
  };
}

export type Recorder = ReturnType<typeof createRecorder>;
