import * as SQLite from "expo-sqlite";

// Keep one database connection for the application.
let dbPromise = null;

export function getDatabase() {
    if (!dbPromise) {
        dbPromise = SQLite.openDatabaseAsync("money-tracker.db");
    }

    return dbPromise;
}

// Create the database tables and indexes.
export async function initializeDatabase() {
    const db = await getDatabase();

    await db.execAsync(`
        PRAGMA journal_mode = WAL;

        CREATE TABLE IF NOT EXISTS transactions (
            id TEXT PRIMARY KEY NOT NULL,
            account_id TEXT NOT NULL,
            amount_paise INTEGER NOT NULL,
            currency TEXT NOT NULL,
            direction TEXT NOT NULL,
            merchant TEXT,
            original_merchant TEXT,
            category TEXT,
            status TEXT NOT NULL,
            occurred_at TEXT NOT NULL,
            updated_at TEXT,
            month_key TEXT NOT NULL,
            raw_data TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS sync_state (
            key TEXT PRIMARY KEY NOT NULL,
            value TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS transaction_tombstones (
            id TEXT PRIMARY KEY NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_transactions_month
        ON transactions(month_key);

        CREATE INDEX IF NOT EXISTS idx_transactions_occurred_at
        ON transactions(occurred_at);
    `);

    return db;
}


/**
 * Save a value in sync_state.
 */
export async function saveSyncState(key, value) {
    const db = await getDatabase();

    await db.runAsync(
        `INSERT INTO sync_state (key, value)
         VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET
         value = excluded.value`,
        [key, String(value)]
    );
}

/**
 * Read a value from sync_state.
 */
export async function getSyncState(key) {
    const db = await getDatabase();

    const result = await db.getFirstAsync(
        `SELECT value FROM sync_state WHERE key = ?`,
        [key]
    );

    return result?.value ?? null;
}