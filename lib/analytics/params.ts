/** فئة السعر (دينار ليبي)، مطابقة للتطبيق. undefined لغير ليبيا أو بلا سعر. */
export function priceBand(price: number | null | undefined, country?: string | null): string | undefined {
  if (!price || price <= 0 || (country && country !== "LY")) return undefined;
  if (price < 20000) return "lt20k";
  if (price < 40000) return "20to40k";
  if (price < 70000) return "40to70k";
  if (price < 120000) return "70to120k";
  return "gte120k";
}
