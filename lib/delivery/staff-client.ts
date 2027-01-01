/** What staff read about deliveries, and the calls of their decisions. From the server: a list the browser kept is no base for a decision. */
import { Timestamp, collection, doc, getDocFromServer, getDocsFromServer, limit, orderBy, query, where } from "firebase/firestore";
import { call, pageOf, refused, type Cursor, type Page } from "@/lib/electronics/client";
import { db } from "@/lib/firebase";
import { orders } from "./client";
import { parseOrder, type Order } from "./core";
import {
  driversQuery, ordersQuery, parseDriver, parseDriverFile, parseEvent, type Driver, type DriverDecision, type DriverFile, type DriverTab, type OrderEvent, type OrderTab, type StaffQuery,
} from "./staff";

const shown = <T>(p: Page<T | null>): Page<T> => ({ ...p, items: p.items.filter((x): x is T => x !== null) as T[] });
const drivers = () => collection(db, "delivery_drivers");
const build = (from: ReturnType<typeof orders>, q: StaffQuery) => query(from, ...q.where.map(([f, op, v]) => where(f, op, v)), orderBy(q.orderBy, q.dir));

export const fetchDrivers = async (tab: DriverTab, cursor: Cursor): Promise<Page<Driver>> =>
  shown(await pageOf(build(drivers(), driversQuery(tab)), cursor, (d) => parseDriver(d.id, d.data())));
export const fetchOrders = async (tab: OrderTab, cursor: Cursor): Promise<Page<Order>> =>
  shown(await pageOf(build(orders(), ordersQuery(tab, Timestamp.now())), cursor, (d) => parseOrder(d.id, d.data())));

export async function readDriver(uid: string): Promise<{ driver: Driver; file: DriverFile } | null> {
  const [d, f] = await Promise.all([getDocFromServer(doc(drivers(), uid)), getDocFromServer(doc(db, "delivery_driver_private", uid))]);
  const driver = d.exists() ? parseDriver(d.id, d.data()) : null;
  return driver && { driver, file: parseDriverFile(f.data() ?? {}) };
}
export async function readOrder(id: string): Promise<{ order: Order; events: OrderEvent[] } | null> {
  try {
    const at = doc(orders(), id);
    const [d, e] = await Promise.all([getDocFromServer(at), getDocsFromServer(query(collection(at, "events"), orderBy("at", "asc"), limit(200)))]);
    const order = d.exists() ? parseOrder(d.id, d.data()) : null;
    return order && { order, events: e.docs.map((x) => parseEvent(x.id, x.data())) };
  } catch (e) {
    if (refused(e)) return null;
    throw e;
  }
}
export const readTrials = async (): Promise<string[]> => (await getDocsFromServer(query(collection(db, "delivery_trial"), limit(100)))).docs.map((d) => d.id);

/** About the request the reviewer was looking at: the server refuses when the driver sent another one meanwhile. */
export const reviewDriver = (d: Driver, action: DriverDecision, why: { reasonCode: string; note: string } | null) =>
  call("reviewDeliveryDriver", { driverId: d.uid, action, revision: d.revision, ...why });
export const setTrial = (uid: string, on: boolean) => call("setDeliveryTrial", { uid, on });
export const cancelAsStaff = (orderId: string, reason: string, goods: string | null) => call("cancelDeliveryOrder", { orderId, reason, ...(goods && { goods }) });
export const resolveIssue = (orderId: string, note: string) => call("resolveDeliveryIssue", { orderId, note });
/** A private paper as a picture for this page only. The server writes down who opened it. */
export async function openDriverPaper(driverId: string, which: string): Promise<string> {
  const r = await call("deliveryStaffFile", { driverId, which });
  return `data:${/^image\/(jpeg|png|webp)$/.test(String(r.type)) ? r.type : "image/jpeg"};base64,${r.data}`;
}
