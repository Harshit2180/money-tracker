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


## UI and Architecture Decisions

### 1. List Rendering: FlatList
- Chose React Native's FlatList over FlashList and SectionList.
- FlatList provides built-in virtualization and handles the current dataset of 4,686 transactions smoothly.
- Used a single flattened array containing month headers and transaction rows.
- Used stable transaction IDs as list keys.

### 2. Navigation: Expo Router
- Chose Expo Router for file-based navigation.
- Used `app/transaction/[id].js` for transaction details.
- Passed only the transaction ID through navigation instead of the entire transaction object.

### 3. Transaction Store: In-memory
- Created a shared transaction store to retrieve transactions by ID.
- Avoided passing large transaction objects through navigation parameters.
- Persistence is intentionally deferred to Day 5.

### 4. Search Optimization
- Implemented case-insensitive merchant search.
- Added a 250ms debounce to reduce unnecessary filtering.
- Used useMemo to avoid recalculating filtered results unnecessarily.

### 5. Rendering Optimization
- Used React.memo for TransactionRow and MonthHeader.
- Used useCallback for stable transaction navigation callbacks.
- Used useMemo for monthly grouping and flattened list data.

### 6. Original API Data
- Preserved normalized transaction fields alongside original API records.
- Retained original merchant information and raw metadata for the detail screen.
- Applied the same preservation logic to incremental updates.

### 7. Performance Verification
- Tested with 4,686 transactions across 13 months.
- Verified scrolling on Android.
- Verified merchant search and navigation.
- No noticeable scrolling lag observed during manual testing.



## Offline-first architecture

### Storage
- Chose Expo SQLite for persistent transaction storage.
- Transactions use `id` as the primary key.
- Added indexes for month and transaction date.
- Cached transactions are loaded before network synchronization.

### Synchronization
- Full sync downloads transactions page by page.
- Each page and its next cursor are saved atomically.
- Incremental changes are applied using upsert and deletion tombstones.
- Latest `updated_at` wins when versions conflict.
- A single-flight promise prevents concurrent sync operations.
- Existing cached data is never cleared just because synchronization fails.

### Network reliability
- NetInfo monitors connectivity.
- Sync is triggered when connectivity returns.
- API requests have a 10-second timeout.
- Network errors, HTTP 429 and HTTP 5xx errors are retried.
- HTTP 401 is not retried.

### User experience
- Cached transactions appear before synchronization.
- Offline banner indicates lack of connectivity.
- Last successful sync time is displayed.
- Syncing status is displayed during synchronization.
- Failed synchronization displays a warning while preserving cached data.

### Remaining verification
- [ ] App opens in airplane mode with saved transactions.
- [ ] Server failure during pagination preserves completed pages.
- [ ] Restart resumes from the saved cursor.
- [ ] Reconnection triggers synchronization.
- [ ] Multiple sync requests do not run simultaneously.
- [ ] Last-updated timestamp changes after successful sync.
