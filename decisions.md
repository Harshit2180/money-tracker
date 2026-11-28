# Technical Decision Log — Simplify Money

## Decision 1: Store monetary values as integer paise

**Decision:** Use integer paise (`amountMinor`) internally instead of floating-point rupee values.

**Reason:**
- Floating-point calculations can introduce precision errors.
- Integer arithmetic provides reliable financial calculations.
- Conversion to rupees can happen only when displaying amounts.

**Example:**

₹516.49 is stored as `51649` paise.

## Decision 2: Normalize legacy and modern transaction schemas

**Decision:** Convert both transaction formats into one common transaction structure before using them in application logic.

**Reason:**
- The API contains two different transaction schemas.
- A common structure simplifies filtering, sorting and displaying transactions.
- Application components won't need to handle legacy and modern formats separately.

## Decision 3: Apply incremental changes before normalization

**Decision:** Merge transaction updates and deletions into the initial transaction history before normalizing the final dataset.

**Reason:**
- The changes endpoint can update existing transactions or delete them.
- Normalizing stale records before applying changes could leave outdated information.
- Deduplication and merging ensure that the latest transaction state is used.

## Decision 4: Use IST for monthly aggregation

**Decision:** Convert timestamps to Indian Standard Time before grouping transactions by calendar month.

**Reason:**
- The checkpoint uses Indian calendar months.
- UTC timestamps near midnight can belong to a different calendar month in IST.
- Using IST ensures monthly summaries match the expected reporting period.


# Domain Decisions

1. **Money representation:** Store and calculate money as integer paise to avoid floating-point rounding errors.
2. **Month boundaries:** Group transactions by calendar month in the `Asia/Kolkata` time zone.
3. **Incremental sync:** Merge changes by transaction ID; the latest update wins, and delete events remove the transaction.
4. **Own-account transfers:** Exclude movements between the user's own accounts from both spending and income.
5. **Transfer detection limits:** Exclude transactions identified as own-account transfers using explicit account relationship metadata. Matching amounts alone is not sufficient evidence of a transfer.
6. **Summary inclusion policy:** Include only posted transactions. Count posted credits as income and posted debits as expenses, except own-account transfers. Refunds and reversals follow their normalized direction; they have no separate treatment in the current summary.

## Known issue

Monthly income matches `checkpoint.json`, but spending differs for May–October 2026. The discrepancy is not resolved yet; do not treat the checkpoint comparison as passed.
