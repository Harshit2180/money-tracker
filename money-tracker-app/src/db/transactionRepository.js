import { getDatabase } from "./database";
import { toIstMonthKey } from "../domain/date";
import { normalise } from "../domain/normalise";

/**
 * Insert new transactions or update existing ones.
 * Only a newer transaction version can replace an existing record.
 */
export async function upsertTransactions(transactions) {
    if (!Array.isArray(transactions)) {
        throw new Error("Transactions must be an array");
    }

    const db = await getDatabase();

    await db.withTransactionAsync(async () => {
        for (const transaction of transactions) {
            const monthKey = toIstMonthKey(transaction.occurredAt);

            if (!monthKey) {
                throw new Error(
                    `Invalid transaction date: ${transaction.id}`
                );
            }

            await db.runAsync(
                `INSERT INTO transactions (
                    id,
                    account_id,
                    amount_paise,
                    currency,
                    direction,
                    merchant,
                    original_merchant,
                    category,
                    status,
                    occurred_at,
                    updated_at,
                    month_key,
                    raw_data
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)

                ON CONFLICT(id) DO UPDATE SET
                    account_id = excluded.account_id,
                    amount_paise = excluded.amount_paise,
                    currency = excluded.currency,
                    direction = excluded.direction,
                    merchant = excluded.merchant,
                    original_merchant = excluded.original_merchant,
                    category = excluded.category,
                    status = excluded.status,
                    occurred_at = excluded.occurred_at,
                    updated_at = excluded.updated_at,
                    month_key = excluded.month_key,
                    raw_data = excluded.raw_data

                WHERE
                    COALESCE(excluded.updated_at, '') >
                    COALESCE(transactions.updated_at, '')`,
                [
                    transaction.id,
                    transaction.accountId,
                    transaction.amountPaise,
                    transaction.currency,
                    transaction.direction,
                    transaction.merchant,
                    transaction.originalMerchant ?? null,
                    transaction.category,
                    transaction.status,
                    transaction.occurredAt,
                    transaction.updatedAt,
                    monthKey,
                    JSON.stringify(transaction.rawData ?? {}),
                ]
            );
        }
    });

    return transactions.length;
}


/**
 * Save one page of transactions and its sync cursor atomically.
 *
 * If the database transaction fails, neither the transactions
 * nor the cursor will be committed.
 */
export async function saveTransactionPage(
    transactions,
    nextCursor,
    syncToken,
    isComplete = false
) {
    if (!Array.isArray(transactions)) {
        throw new Error("Transactions must be an array");
    }

    const db = await getDatabase();

    await db.withTransactionAsync(async () => {
        for (const transaction of transactions) {
            const monthKey = toIstMonthKey(transaction.occurredAt);

            if (!monthKey) {
                throw new Error(
                    `Invalid transaction date: ${transaction.id}`
                );
            }

            await db.runAsync(
                `INSERT INTO transactions (
                    id,
                    account_id,
                    amount_paise,
                    currency,
                    direction,
                    merchant,
                    original_merchant,
                    category,
                    status,
                    occurred_at,
                    updated_at,
                    month_key,
                    raw_data
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)

                ON CONFLICT(id) DO UPDATE SET
                    account_id = excluded.account_id,
                    amount_paise = excluded.amount_paise,
                    currency = excluded.currency,
                    direction = excluded.direction,
                    merchant = excluded.merchant,
                    original_merchant = excluded.original_merchant,
                    category = excluded.category,
                    status = excluded.status,
                    occurred_at = excluded.occurred_at,
                    updated_at = excluded.updated_at,
                    month_key = excluded.month_key,
                    raw_data = excluded.raw_data

                WHERE
                    COALESCE(excluded.updated_at, '') >
                    COALESCE(transactions.updated_at, '')`,
                [
                    transaction.id,
                    transaction.accountId,
                    transaction.amountPaise,
                    transaction.currency,
                    transaction.direction,
                    transaction.merchant,
                    transaction.originalMerchant ?? null,
                    transaction.category,
                    transaction.status,
                    transaction.occurredAt,
                    transaction.updatedAt,
                    monthKey,
                    JSON.stringify(transaction.rawData ?? {}),
                ]
            );
        }

        // Save the cursor and sync token in the SAME transaction.
        await db.runAsync(
            `INSERT INTO sync_state (key, value)
             VALUES (?, ?)
             ON CONFLICT(key) DO UPDATE SET
             value = excluded.value`,
            ["full_sync_cursor", nextCursor ?? ""]
        );

        await db.runAsync(
            `INSERT INTO sync_state (key, value)
             VALUES (?, ?)
             ON CONFLICT(key) DO UPDATE SET
             value = excluded.value`,
            ["full_sync_token", syncToken]
        );

        await db.runAsync(
            `INSERT INTO sync_state (key, value)
             VALUES (?, ?)
             ON CONFLICT(key) DO UPDATE SET
             value = excluded.value`,
            ["full_sync_complete", isComplete ? "true" : "false"]
        );
    });

    return transactions.length;
}


/**
 * Read all saved transactions from SQLite.
 */
export async function getAllTransactions() {
    const db = await getDatabase();

    const rows = await db.getAllAsync(`
        SELECT *
        FROM transactions
        ORDER BY occurred_at DESC
    `);

    return rows.map(row => ({
        id: row.id,
        accountId: row.account_id,
        amountPaise: row.amount_paise,
        currency: row.currency,
        direction: row.direction,
        merchant: row.merchant,
        originalMerchant: row.original_merchant,
        category: row.category,
        status: row.status,
        occurredAt: row.occurred_at,
        updatedAt: row.updated_at,
        rawData: JSON.parse(row.raw_data),
    }));
}



/**
 * Apply incremental API changes to SQLite.
 * Updates and deletions are processed atomically.
*/

export async function applyTransactionChanges(changes,
    nextCursor,
    requestSyncToken,
    responseSyncToken,
    isComplete = false
) {
    if (!Array.isArray(changes)) {
        throw new Error("Changes must be an array");
    }

    const db = await getDatabase();

    await db.withTransactionAsync(async () => {
        for (const change of changes) {
            if (
                !change ||
                typeof change !== "object" ||
                Array.isArray(change) ||
                change.id === undefined ||
                change.id === null
            ) {
                continue;
            }

            const id = String(change.id).trim();

            if (!id) {
                continue;
            }

            const updatedAt = change.updated_at;

            if (
                typeof updatedAt !== "string" ||
                !Number.isFinite(Date.parse(updatedAt))
            ) {
                continue;
            }

            // Find the newest known version, including deletions.
            const current = await db.getFirstAsync(
                `SELECT MAX(updated_at) AS updated_at
                 FROM (
                    SELECT updated_at FROM transactions WHERE id = ?
                    UNION ALL
                    SELECT updated_at FROM transaction_tombstones WHERE id = ?
                 )`,
                [id, id]
            );

            const currentTime = current?.updated_at
                ? Date.parse(current.updated_at)
                : Number.NEGATIVE_INFINITY;

            const incomingTime = Date.parse(updatedAt);

            // Ignore older or equal versions.
            if (incomingTime <= currentTime) {
                continue;
            }

            if (change.deleted === true) {
                await db.runAsync(
                    "DELETE FROM transactions WHERE id = ?",
                    [id]
                );

                await db.runAsync(
                    `INSERT INTO transaction_tombstones (id, updated_at)
                     VALUES (?, ?)
                     ON CONFLICT(id) DO UPDATE SET
                     updated_at = excluded.updated_at`,
                    [id, updatedAt]
                );

                continue;
            }

            const result = normalise(change);

            if (!result.ok) {
                continue;
            }

            const transaction = {
                ...result.transaction,
                originalMerchant:
                    change.merchant ?? change.merchant_name ?? null,
                rawData: change,
            };

            const monthKey = toIstMonthKey(transaction.occurredAt);

            if (!monthKey) {
                continue;
            }

            await db.runAsync(
                `INSERT INTO transactions (
                    id, account_id, amount_paise, currency,
                    direction, merchant, original_merchant,
                    category, status, occurred_at, updated_at,
                    month_key, raw_data
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                    account_id = excluded.account_id,
                    amount_paise = excluded.amount_paise,
                    currency = excluded.currency,
                    direction = excluded.direction,
                    merchant = excluded.merchant,
                    original_merchant = excluded.original_merchant,
                    category = excluded.category,
                    status = excluded.status,
                    occurred_at = excluded.occurred_at,
                    updated_at = excluded.updated_at,
                    month_key = excluded.month_key,
                    raw_data = excluded.raw_data
                WHERE excluded.updated_at > transactions.updated_at`,
                [
                    transaction.id,
                    transaction.accountId,
                    transaction.amountPaise,
                    transaction.currency,
                    transaction.direction,
                    transaction.merchant,
                    transaction.originalMerchant,
                    transaction.category,
                    transaction.status,
                    transaction.occurredAt,
                    transaction.updatedAt,
                    monthKey,
                    JSON.stringify(transaction.rawData ?? {}),
                ]
            );

            // A newer active version supersedes an older tombstone.
            await db.runAsync(
                `DELETE FROM transaction_tombstones
                 WHERE id = ? AND updated_at < ?`,
                [id, updatedAt]
            );
        }

        // Save incremental sync progress atomically.
        if (isComplete) {
            // All changes have been processed.
            await db.runAsync(
                `INSERT INTO sync_state (key, value)
         VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET
         value = excluded.value`,
                ["full_sync_token", responseSyncToken]
            );

            await db.runAsync(
                `INSERT INTO sync_state (key, value)
         VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET
         value = excluded.value`,
                ["changes_in_progress", "false"]
            );

            await db.runAsync(
                `INSERT INTO sync_state (key, value)
         VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET
         value = excluded.value`,
                ["changes_cursor", ""]
            );

            await db.runAsync(
                `INSERT INTO sync_state (key, value)
         VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET
         value = excluded.value`,
                ["changes_since_token", ""]
            );
        } else {
            // Save progress so an interrupted sync can resume.
            const syncState = [
                ["changes_cursor", nextCursor ?? ""],
                ["changes_since_token", requestSyncToken],
                ["changes_in_progress", "true"],
            ];

            for (const [key, value] of syncState) {
                await db.runAsync(
                    `INSERT INTO sync_state (key, value)
             VALUES (?, ?)
             ON CONFLICT(key) DO UPDATE SET
             value = excluded.value`,
                    [key, value]
                );
            }
        }
    });

    return changes.length;
}
