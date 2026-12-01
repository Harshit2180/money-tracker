# Money Tracker — Track

A React Native implementation of the Track transaction-history experience for the Simplify Money Frontend Engineer assignment.

The application provides a month-wise transaction history, merchant search, transaction details, persistent local storage, and incremental synchronisation with a mock banking API.

## Tech Stack

| Technology   | Purpose                             |
| ------------ | ----------------------------------- |
| React Native | Mobile application                  |
| Expo SDK 58  | Development and build tooling       |
| Expo Router  | Navigation                          |
| JavaScript   | Application logic                   |
| SQLite       | Persistent transaction storage      |
| NetInfo      | Network connectivity detection      |
| Jest         | Automated testing                   |
| SQL.js       | In-memory SQLite repository testing |

## Features

- Browse transaction history grouped by month.
- View monthly income and spending summaries.
- Search transactions by merchant.
- Open individual transactions to inspect their details.
- Load previously saved transaction history from local SQLite storage.
- Synchronise transaction history with the mock API, including incremental updates and deletions.
- Preserve cached transaction data when network requests fail.

## Project Structure

```text
money-tracker/
│
├── money-tracker-app/
│   ├── app/                 # Screens and navigation
│   ├── src/
│   │   ├── api/             # API requests
│   │   ├── db/              # SQLite database and repository
│   │   ├── domain/          # Business logic and normalisation
│   │   └── services/        # Transaction and sync services
│   ├── package.json
│   └── ...
│
├── track-api-mock/
│   ├── server.js
│   ├── fixtures/
│   └── README.md
│
├── data-audit/              # Dataset investigation scripts
├── data-notes.md            # Data observations
├── decisions.md             # Engineering decision log
└── README.md
```

## Setup and Run Instructions

### Prerequisites

- Node.js 18 or newer
- npm
- Expo Go or an Android/iOS development environment

### 1. Start the Mock API

Open a terminal from the project root:

```bash
cd track-api-mock
node server.js
```

The API starts at:

```text
http://localhost:4010
```

The mock server does not require additional npm dependencies.

### 2. Configure the API URL

Open a second terminal.

For an Android emulator (Windows PowerShell):

```powershell
$env:EXPO_PUBLIC_API_URL="http://10.0.2.2:4010"
```

For an iOS simulator:

```bash
export EXPO_PUBLIC_API_URL=http://localhost:4010
```

For a physical device connected to the same Wi-Fi network, use your computer's local IP address:

```powershell
$env:EXPO_PUBLIC_API_URL="http://YOUR_COMPUTER_IP:4010"
```

### 3. Install and Start the App

From the project root:

```bash
cd money-tracker-app
npm install
npm start
```

Use the Expo CLI instructions to open the application in your chosen environment.

### 4. Run Automated Tests

From the `money-tracker-app` directory:

```bash
npx jest --runInBand
```

The current automated test suite contains 10 test suites and 74 passing tests.

## How to Use the App

1. Start the mock API and launch the application using the setup instructions above.
2. Open the Track screen to view the transaction history grouped by month.
3. Scroll through the list to browse transactions from different months and view the monthly income and spending summaries.
4. Use the merchant search field to find matching transactions.
5. Select a transaction to open its detail screen.
6. Trigger a refresh to request the latest transaction data from the mock API.
7. After the initial data has been saved, reopen the app or use it without a network connection to view the locally cached transaction history.

The availability of fresh data depends on the mock API being reachable. Previously saved transactions remain available locally when a sync request fails.

## Architecture

The application separates UI, API communication, business logic, persistence, and synchronisation.

### Main Components

| Component       | Responsibility                                                             |
| --------------- | -------------------------------------------------------------------------- |
| `app/`          | Track screen, transaction details, and navigation                          |
| `src/api/`      | Fetch transaction pages and incremental changes                            |
| `src/domain/`   | Normalisation, money handling, dates, deduplication, and monthly summaries |
| `src/services/` | Coordinate transaction fetching, synchronisation, and local storage        |
| `src/db/`       | SQLite database initialisation and transaction repository                  |

### Data Flow

```text
Mock API
   |
   v
API Layer
   |
   v
Transaction Service
   |
   +----> Normalisation
   |
   +----> Deduplication and merging
   |
   v
SQLite Repository
   |
   v
Local Transaction Data
   |
   v
Track UI
```

### Synchronisation Strategy

The application uses a local-first synchronisation approach.

**1. Initial Full Sync**

- Fetches transaction history using paginated API requests.
- Normalises incoming records.
- Saves each page to SQLite.
- Persists the pagination cursor and sync token.
- Resumes from the saved cursor if a full sync is interrupted.

**2. Incremental Sync**

- Uses the previously saved sync token.
- Fetches transactions created, updated, or deleted since the previous sync.
- Uses pagination for large change sets.
- Saves progress so an incomplete sync can resume.

**3. Duplicate and Version Handling**

- Transaction IDs are used as unique identifiers.
- Newer `updated_at` timestamps take precedence.
- Older or equal versions do not overwrite newer saved versions.
- Deletion tombstones prevent stale updates from restoring deleted transactions.

**4. Offline Behaviour**

- Previously saved transactions are loaded from SQLite.
- Network failures do not require clearing local transaction history.
- NetInfo detects connectivity changes and triggers synchronisation when the network returns.

**5. Concurrent Sync Protection**

A shared sync promise prevents simultaneous sync requests from running independent synchronisation operations.

## Data Investigation and Engineering Decisions

Before implementing the transaction layer, the mock API dataset was inspected to identify schema inconsistencies, duplicate records, date formats, and incremental changes.

### Dataset Findings

The initial data audit identified the following:

| Finding                    | Observation |
| -------------------------- | ----------- |
| Initial transaction rows   | 4,722       |
| Unique transaction IDs     | 4,675       |
| Duplicate ID groups        | 47          |
| Incremental change records | 50          |
| Incremental upserts        | 43          |
| Incremental deletions      | 7           |
| Final transaction count    | 4,686       |
| Internal transfers         | 50          |

### Important Data Oddities

**1. Multiple transaction schemas**

The API contains both legacy and modern records.

- Legacy: `account`, `amount`, `txn_time`, `type`, `merchant_name`.
- Modern: `account_id`, `amount_minor`, `occurred_at`, `direction`, `merchant`.

Both formats are normalised into a common transaction structure.

**2. Different monetary representations**

- Legacy records represent rupee amounts as strings.
- Modern records represent amounts as integer minor units (paise).

The application stores monetary values as integer paise to avoid floating-point precision errors.

**3. Different timestamp formats**

- Legacy records use Unix timestamps in seconds.
- Modern records use ISO 8601 timestamps.

All monthly grouping uses Indian Standard Time (IST, UTC+05:30).

For example, `2025-09-30T19:15:00Z` falls on October 1 in IST.

**4. Duplicate transaction IDs**

The initial dataset contained 47 duplicate ID groups. Investigation found these to be exact duplicates rather than conflicting versions.

Transaction IDs are therefore used for deduplication and database uniqueness.

**5. Incremental deletions**

The changes endpoint includes deletion records with `deleted: true`. These are handled using local deletion tombstones so stale updates cannot restore deleted transactions.

**6. Internal transfers**

Modern records use `counterparty.type === "OWN_ACCOUNT"`, while legacy records use `linked_account`.

Confirmed internal transfers remain visible in transaction history but are excluded from income and spending summaries.

**7. API rate limiting**

The mock API can return HTTP 429 responses. The API client uses retry handling with exponential backoff for rate-limited and server-error responses.

### Engineering Decisions

| Area                | Decision                                               | Reason                               |
| ------------------- | ------------------------------------------------------ | ------------------------------------ |
| Money               | Store integer paise                                    | Avoid floating-point errors          |
| Dates               | Use IST for month grouping                             | Match Indian calendar months         |
| Normalisation       | Convert legacy and modern records into one structure   | Keep application logic consistent    |
| Deduplication       | Use transaction ID                                     | Prevent duplicate transactions       |
| Conflict resolution | Newer `updated_at` wins                                | Preserve the latest known version    |
| Deletions           | Use tombstones                                         | Prevent stale records from returning |
| Internal transfers  | Exclude confirmed own-account transfers from summaries | Avoid inflating income and spending  |
| Summary policy      | Include only posted transactions                       | Avoid counting pending transactions  |
| Persistence         | Use SQLite                                             | Preserve history offline             |
| Synchronisation     | Save pages and cursors atomically                      | Support interrupted sync recovery    |

### Summary Calculation Policy

- Only `POSTED` transactions are included.
- Posted credits count as income.
- Posted debits count as expenses.
- Confirmed own-account transfers count as neither income nor expenses.
- Refunds and reversals follow their normalised direction; no separate treatment is currently implemented.

### Known Data Discrepancy

Monthly income matches the supplied backend checkpoint, but spending totals differ for May–October 2026.

This discrepancy remains unresolved. The application does not claim that its spending totals match the checkpoint.

## Testing

The project uses Jest for automated testing.

### Current Test Results

Latest full test run:

| Metric             |      Result |
| ------------------ | ----------: |
| Test suites passed |          10 |
| Tests passed       |          74 |
| Failed tests       |           0 |
| Execution time     | 4.8 seconds |

Run the complete suite:

```bash
npx jest --runInBand
```

### Test Coverage Areas

- Monetary parsing and precision.
- Legacy and modern transaction normalisation.
- IST date conversion and month grouping.
- Duplicate transaction handling.
- Monthly income and expense summaries.
- Own-account transfer exclusion.
- Transaction synchronisation and retry handling.
- Concurrent sync request protection.
- SQLite persistence and version conflict handling.
- Deletion tombstones and stale-update protection.
- Atomic rollback and sync-state persistence.

### Repository Integration Testing

Repository integration tests exercise the actual exported transaction repository functions using an in-memory SQLite database powered by SQL.js.

They cover:

- Persisting transactions and retaining the newest version.
- Deleting transactions and rejecting stale updates.
- Restoring transactions after newer updates.
- Rolling back failed page writes.
- Persisting full-sync cursors, tokens, and completion state.

These tests use a SQL.js adapter rather than the Expo SQLite runtime on a physical device.

## Performance Considerations

The application includes several rendering optimisations:

- `FlatList` for virtualised transaction rendering.
- `React.memo` for transaction rows and month headers.
- `useMemo` for monthly grouping and flattened list data.
- `useCallback` for stable navigation callbacks.
- 250 ms debounce for merchant search.

The application was manually tested with 4,686 transactions across 13 months. Scrolling, merchant search, and transaction navigation were checked on Android, with no noticeable scrolling lag observed during that manual test.

Formal release-build performance benchmarking and measured frame-rate comparisons have not been completed.

## Known Limitations and Unfinished Verification

1. Monthly spending totals differ from the supplied checkpoint for May–October 2026. The discrepancy remains unresolved.
2. Release-build performance has not been formally measured on a physical Android device.
3. Real-device airplane-mode restart behaviour has not been verified.
4. Interrupted sync recovery has automated coverage, but full process-kill and restart behaviour has not been verified on a physical device.
5. Reconnection-triggered synchronisation has not been fully verified in a physical-device test.
6. The repository integration tests use SQL.js rather than the actual Expo SQLite runtime.
7. Alternative fixture testing was skipped.

## AI Usage Disclosure

### AI Tool Used

**ChatGPT (OpenAI)**

ChatGPT was used as a development assistant throughout the project.

### How It Was Used

- Understanding unfamiliar React Native and Expo concepts.
- Discussing application architecture and implementation approaches.
- Debugging JavaScript, React Native, and API integration issues.
- Designing and improving unit and integration tests.
- Reviewing data-normalisation, transaction-merging, and synchronisation logic.
- Improving project documentation, including the README and engineering decision log.

All generated suggestions were reviewed, adapted, and tested during implementation. ChatGPT was used as an assistant; implementation decisions and verification were carried out as part of the development process.

### Example of AI-Assisted Development

ChatGPT helped explore approaches for handling inconsistent transaction data from legacy and modern API responses. The suggested approaches were evaluated against the actual API fixtures and data audit results before being incorporated into the normalisation and testing logic.

### Example of an Incorrect or Unsuitable AI Suggestion

While implementing the money parsing utility, an initial approach treated shorthand decimal input such as `.5` as a valid amount. I reviewed the input requirements and decided that shorthand without a leading zero should be rejected.

| Input | Initial behaviour | Final behaviour |
| ----- | ----------------- | --------------- |
| `.5`  | Accepted as 50 paise | Rejected |
| `0.5` | Accepted as 50 paise | Accepted as 50 paise |

The parser was updated to require a leading zero for decimal values below one rupee, and the tests were updated to verify both cases.

**Difference:** The final implementation applies stricter input validation and rejects the ambiguous `.5` representation while accepting the explicit `0.5` representation.

## Submission Links

Add or update the links below before submitting the assignment:

- **Android APK / installable build:** [Download APK](https://expo.dev/accounts/harshitchopra/projects/money-tracker-app/builds/b41819c0-71d4-4080-a2a1-cad1f7c6244f)
- 
