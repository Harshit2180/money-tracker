
import {
    fetchAllTransactions,
    fetchTransactionChanges,
} from "../api/transactions";

import { normalise } from "../domain/normalise";
import { mergeTransactions } from "../domain/mergeTransactions";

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
