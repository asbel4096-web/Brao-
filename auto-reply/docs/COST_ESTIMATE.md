# Cost estimate

An estimate, not a measurement: no real AI call has been made.

## AI

The default model is `claude-haiku-5-5`, at $0.10 per million input tokens and $0.50 per million output tokens (read 2026-12-26; confirm before launch).

A typical call is assumed to be 1,100 tokens in and 90 out: **$0.000155**. The largest call the settings allow, 3,000 in and 700 out, costs **$0.00065**.

| Comments a month | If 15% need AI | Typical cost | Largest cost |
| --- | --- | --- | --- |
| 1,000 | 150 | $0.02 | $0.10 |
| 5,000 | 750 | $0.12 | $0.49 |
| 20,000 | 3,000 | $0.47 | $1.95 |

The 15% is an assumption. The Usage page shows the real figure.

## What keeps it low

1. Rules, keywords and templates answer first, at no AI cost.
2. The same question in the same context reuses the saved answer.
3. Thanks, prayers, spam, complaints and suspicious text never reach AI.
4. Comments and answers have a length limit.
5. Daily and monthly limits per customer. At the limit, comments wait for a person.
6. If the price is not set in the variables, AI stays off.

## Other services

- **Vercel**: the paid plan's price, see vercel.com/pricing.
- **Firestore**: each comment causes a small number of reads and writes. Measure during the trial.
- **Scheduled function**: about 43,200 short runs a month.
- **Meta**: the comment APIs have no charge in the documentation read, but they have rate limits.
