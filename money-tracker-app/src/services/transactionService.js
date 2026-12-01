
import { fetchAllTransactions, fetchTransactionChanges, fetchTransactionsPage, fetchTransactionChangesPage } from "../api/transactions";
import { normalise } from "../domain/normalise";
import { mergeTransactions } from "../domain/mergeTransactions";
import { saveTransactionPage, applyTransactionChanges } from "../db/transactionRepository";
import { getSyncState } from "../db/database";


let syncPromise = null;
/**
 * Get the version timestamp of a raw transaction.
 */
function getVersionTime(updatedAt) {
    if (typeof updatedAt !== "string" || !updatedAt.trim()) {
        return Number.NEGATIVE_INFINITY;
    }

    const time = Date.parse(updatedAt);

    return Number.isNaN(time) ? Number.NEGATIVE_INFINITY : time;
}


/**
 * Normalize one page of raw API transactions.
 */
export function normaliseTransactionPage(rawTransactions) {
    const validTransactions = [];
    const rejected = [];

    for (const raw of rawTransactions) {
        const result = normalise(raw);

        if (result.ok) {
            validTransactions.push({
                ...result.transaction,
                originalMerchant:
                    raw.merchant ?? raw.merchant_name ?? null,
                rawData: raw,
            });
        } else {
            rejected.push({
                raw,
                reason: result.reason,
            });
        }
    }

    return {
        transactions: validTransactions,
        rejected,
    };
}


/**
 * Perform a resumable, page-by-page full sync.
 */

async function performSync() {
    // STEP 1: Check whether the initial full sync is complete.
    const isFullSyncComplete =
        (await getSyncState("full_sync_complete")) === "true";

    // STEP 2: Perform or resume full sync if necessary.
    if (!isFullSyncComplete) {
        let cursor = await getSyncState("full_sync_cursor");

        console.log("Starting/resuming full sync");

        while (true) {
            const page = await fetchTransactionsPage(cursor);

            const normalized = normaliseTransactionPage(
                page.transactions
            );

            await saveTransactionPage(
                normalized.transactions,
                page.nextCursor,
                page.syncToken,
                page.nextCursor === null
            );

            console.log(
                `Full sync: saved ${normalized.transactions.length} transactions`
            );

            if (!page.nextCursor) {
                console.log("Full sync completed");
                break;
            }

            cursor = page.nextCursor;
        }
    }

    // STEP 3: Read incremental sync progress.
    const changesInProgress =
        (await getSyncState("changes_in_progress")) === "true";

    let changesCursor = changesInProgress
        ? await getSyncState("changes_cursor")
        : null;

    const requestSyncToken = changesInProgress
        ? await getSyncState("changes_since_token")
        : await getSyncState("full_sync_token");

    if (!requestSyncToken) {
        throw new Error("Missing sync token for incremental sync");
    }

    console.log(
        changesInProgress
            ? "Resuming incremental sync"
            : "Starting incremental sync"
    );

    // STEP 4: Fetch and apply incremental changes page by page.
    while (true) {
        const page = await fetchTransactionChangesPage(
            requestSyncToken,
            changesCursor
        );

        await applyTransactionChanges(
            page.changes,
            page.nextCursor,
            requestSyncToken,
            page.syncToken,
            page.nextCursor === null
        );

        console.log(
            `Incremental sync: processed ${page.changes.length} changes`
        );

        if (!page.nextCursor) {
            console.log("Incremental sync completed");
            break;
        }

        changesCursor = page.nextCursor;
    }
}

export function syncTransactions() {
    if (syncPromise) {
        console.log("Sync already running. Reusing existing sync.");
        return syncPromise;
    }

    syncPromise = performSync().finally(() => {
        syncPromise = null;
    });

    return syncPromise;
}


/**
 * Fetch, normalize, deduplicate and merge all transactions.
 *
 * 1. Fetch the complete transaction history.
 * 2. Normalize every transaction.
 * 3. Keep the latest version of duplicate IDs.
 * 4. Fetch incremental changes.
 * 5. Merge updates and deletions.
 */
export async function getTransactions() {
    // STEP 1: Fetch the full transaction history.
    const fullResponse = await fetchAllTransactions();

    const rawTransactions = fullResponse.transactions;
    const initialSyncToken = fullResponse.syncToken;

    const validTransactions = [];
    const rejected = [];

    // STEP 2: Normalize the full transaction history.
    for (const raw of rawTransactions) {
        const result = normalise(raw);

        if (result.ok) {
            validTransactions.push({
                ...result.transaction,
                originalMerchant: raw.merchant ?? raw.merchant_name ?? null,
                rawData: raw,
            });
        } else {
            rejected.push({
                raw,
                reason: result.reason,
            });
        }
    }

    // STEP 3: Deduplicate the initial history.
    // Keep the newest version of each transaction ID.
    const transactionsById = new Map();

    for (const transaction of validTransactions) {
        const existing = transactionsById.get(transaction.id);

        if (!existing) {
            transactionsById.set(transaction.id, transaction);
            continue;
        }

        if (
            getVersionTime(transaction.updatedAt) >
            getVersionTime(existing.updatedAt)
        ) {
            transactionsById.set(transaction.id, transaction);
        }
    }

    const uniqueTransactions = Array.from(transactionsById.values());

    // STEP 4: Fetch incremental changes.
    const changesResponse =
        await fetchTransactionChanges(initialSyncToken);

    // STEP 5: Merge updates and deletions.
    const finalTransactions = mergeTransactions(
        uniqueTransactions,
        changesResponse.changes
    );

    return {
        transactions: finalTransactions,
        rejected,
        syncToken: changesResponse.syncToken,
        rawTransactionCount: rawTransactions.length,
        uniqueTransactionCount: uniqueTransactions.length,
        changesCount: changesResponse.changes.length,
    };
}
