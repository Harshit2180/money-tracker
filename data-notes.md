# Data Notes — Simplify Money

## 1. API Overview

The mock API provides account information, transaction history, incremental transaction updates, and monthly summaries.

Available endpoints:

| Endpoint                       | Purpose                                 |
| ------------------------------ | --------------------------------------- |
| `GET /v1/accounts`             | Fetch user accounts                     |
| `GET /v1/transactions`         | Fetch transactions with pagination      |
| `GET /v1/transactions/changes` | Fetch incremental updates and deletions |
| `GET /v1/summary/months`       | Fetch monthly summaries                 |

Base URL: `http://localhost:4010`

## 2. Data Findings and Oddities

### 1. Two different transaction schemas

The API contains both legacy and modern transaction formats.

- Legacy records use fields such as `account`, `amount`, `txn_time`, `type`, and `merchant_name`.
- Modern records use `account_id`, `amount_minor`, `occurred_at`, `direction`, and `merchant`.

Both formats need to be normalized before being used consistently in the application.

### 2. Different money representations

Legacy transactions store amounts as strings representing rupees (e.g. `"516.49"`).

Modern transactions store amounts as integers in minor units (paise), using `amount_minor`.

The application should use integer paise internally to avoid floating-point precision issues.

### 3. Different date representations

Legacy transactions use Unix timestamps in seconds (`txn_time`).

Modern transactions use ISO 8601 timestamps (`occurred_at`).

Dates need to be converted into a consistent format. Monthly reporting must use the Indian calendar timezone (IST, UTC+05:30), rather than simply extracting the month from a UTC timestamp.

### 4. Duplicate transaction IDs

The initial transaction history contained 4,722 rows but only 4,675 unique transaction IDs.

There were 47 duplicate ID groups. Investigation showed that these were exact duplicates, with no conflicting records.

Deduplication by transaction ID is therefore necessary.

### 5. Cursor-based pagination

The transaction endpoint returns paginated results using a cursor.

All pages must be fetched to obtain the complete transaction history. A successful first-page response does not mean the full history has been downloaded.

### 6. Incremental changes include deletions

The changes endpoint returns both updated/new transactions and deletion records.

Deletion records contain an ID and `deleted: true`. These must remove the corresponding transaction from the local dataset.

### 7. Transaction records can change schema

Some transactions initially received in the legacy format appeared in incremental updates using the modern format.

Therefore, merging should be based on transaction ID, and normalization should happen after applying updates.

### 8. Internal transfers

Internal transfers appear in different formats:

- Modern records use `counterparty.type === "OWN_ACCOUNT"`.
- Legacy records use `linked_account`.

These transactions should remain visible in transaction history but should not be counted as income or spending in financial summaries.

### 9. API rate limiting

The mock API can return HTTP 429 (`rate_limited`) when too many requests are made.

The data download process should include retry handling and delays between requests.

### 10. Timezone affects monthly totals

Transactions close to midnight UTC may fall into a different calendar month in India.

For example, `2025-09-30T19:15:00Z` is October 1 in IST.

Monthly aggregation should therefore use IST.

## 3. Data Audit Results

| Metric                      | Result |
| --------------------------- | -----: |
| Initial transaction rows    |  4,722 |
| Unique initial transactions |  4,675 |
| Duplicate rows              |     47 |
| Incremental change records  |     50 |
| Upserts                     |     43 |
| Deletions                   |      7 |
| Final transaction count     |  4,686 |
| Internal transfers          |     50 |

## 4. Normalized Transaction Structure

The application uses a common transaction structure regardless of the original API schema:

- `id`
- `accountId`
- `date`
- `amountMinor`
- `currency`
- `direction`
- `merchant`
- `category`
- `status`
- `isInternalTransfer`
- `counterparty`

This makes downstream application logic independent of whether a transaction originally came from the legacy or modern schema.

## 5. Important Implementation Considerations

1. Fetch every page before treating transaction history as complete.
2. Apply incremental updates and deletions before normalizing the final dataset.
3. Use transaction IDs as unique identifiers.
4. Store and calculate money using integer minor units.
5. Use IST for calendar-month aggregation.
6. Exclude confirmed internal transfers from income and spending totals.
7. Handle API rate limits with retries and backoff.
