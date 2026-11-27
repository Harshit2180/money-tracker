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
