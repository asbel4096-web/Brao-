# Keyword strategy

No search volumes are given here: none were measured. After Search Console is connected, replace assumptions with its real queries. No ranking is promised.

| Priority | Search topic (Arabic) | English meaning | Page |
|---|---|---|---|
| 1 | براتشو كار، Bratsho Car | brand | `/` |
| 1 | سيارات للبيع في ليبيا، سيارات مستعملة ليبيا | cars for sale / used cars in Libya | `/cars` |
| 1 | سيارات للبيع في طرابلس | cars for sale in Tripoli | `/cars/tripoli` |
| 2 | كيا للبيع في ليبيا، هيونداي للبيع | brand pages | `/cars/brand/{brand}` |
| 2 | كيا ريو للبيع | model pages | `/cars/brand/{brand}/{model}` |
| 2 | قطع غيار سيارات ليبيا / طرابلس | spare parts | `/spare-parts`, `/spare-parts/{city}` |
| 2 | صيانة سيارات، ميكانيكي متنقل طرابلس | maintenance services | `/car-services`, `/car-services/{city}` |
| 2 | معارض سيارات في ليبيا | dealerships | `/traders` and each verified dealer |
| 3 | سيارات موديل 2015 | by year | `/cars/year/{year}` |
| 3 | أسعار السيارات في ليبيا، نصائح شراء سيارة مستعملة، زيت المحرك | questions | `/guides/*` |
| Blocked | شقق للإيجار، عقارات طرابلس | real estate | Closed by the Firestore rules |
| Blocked | إلكترونيات | electronics | Section not finished |

## Rules

1. One topic, one page. Filtered `/listings?…` addresses point to `/listings` as the original, so they do not compete.
2. A city, brand, model or year page is indexed only when it has **3 or more** unsold listings. Below that it works for visitors but is `noindex` and absent from the sitemap. It opens by itself when listings arrive.
3. Titles are built from real data only (name, city, price, year).
4. Guides are original, contain no invented prices, and link to the matching marketplace page.

## What will grow traffic most

1. **More approved listings.** With 17 listings most city and brand pages stay closed.
2. Clear titles from sellers: make, model, year.
3. More verified dealers (1 on the audit day).
4. Links from Facebook pages, dealers and Libyan sites to the dealer's own `/@name` page.
5. One useful guide at a time, written from real questions in Search Console.
