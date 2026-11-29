import { normalise } from "./normalise";

function getVersionTime(updatedAt) {
    if (typeof updatedAt !== "string" || updatedAt.trim() === "") {
        return Number.NEGATIVE_INFINITY;
    }

    const time = Date.parse(updatedAt);

    return Number.isNaN(time) ? Number.NEGATIVE_INFINITY : time;
}

/**
 * Merge raw API changes into an array of normalized transactions.
 *
 * - Upserts are normalized before being added.
 * - Deletion markers remove matching transactions.
 * - Older versions are ignored.
 * - The input arrays and objects are not mutated.
 */
export function mergeTransactions(existingTransactions, changes) {
    const transactionsById = new Map();
    const versionById = new Map();

    for (const transaction of existingTransactions) {
        if (!transaction || typeof transaction.id !== "string") {
            continue;
        }

        transactionsById.set(transaction.id, transaction);
        versionById.set(
            transaction.id,
            getVersionTime(transaction.updatedAt)
        );
    }

    for (const change of changes) {
        if (!change || typeof change !== "object" || Array.isArray(change)) {
            continue;
        }

        if (change.id === undefined || change.id === null) {
            continue;
        }

        const id = String(change.id).trim();

        if (id === "") {
            continue;
        }

        const incomingVersion = getVersionTime(change.updated_at);
        const currentVersion = versionById.has(id)
            ? versionById.get(id)
            : Number.NEGATIVE_INFINITY;

        // Do not apply stale changes or replace a version with an equal timestamp.
        if (incomingVersion <= currentVersion) {
            continue;
        }

        if (change.deleted === true) {
            transactionsById.delete(id);
            versionById.set(id, incomingVersion);
            continue;
        }

        const result = normalise(change);

        if (!result.ok) {
            continue;
        }

        transactionsById.set(id, {
            ...result.transaction,
            originalMerchant:
                change.merchant ?? change.merchant_name ?? null,
            rawData: change,
        });
        versionById.set(id, incomingVersion);
    }

    return Array.from(transactionsById.values());
}