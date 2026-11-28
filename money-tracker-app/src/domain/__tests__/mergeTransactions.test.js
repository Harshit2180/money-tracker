import { mergeTransactions } from "../mergeTransactions";

const existingTransaction = {
    id: "txn_1",
    accountId: "acc_4821",
    amountPaise: 1000,
    currency: "INR",
    direction: "debit",
    merchant: "OLD MERCHANT",
    category: "FOOD",
    status: "posted",
    occurredAt: "2026-10-08T12:00:00.000Z",
    updatedAt: "2026-10-09T10:00:00.000Z",
};

const makeUpsert = (overrides = {}) => ({
    id: "txn_1",
    account_id: "acc_4821",
    occurred_at: "2026-10-08T12:00:00Z",
    direction: "debit",
    amount_minor: 2500,
    currency: "INR",
    merchant: "NEW MERCHANT",
    category: "FOOD",
    status: "POSTED",
    updated_at: "2026-10-10T10:00:00Z",
    ...overrides,
});

describe("mergeTransactions", () => {
    test("adds a new transaction", () => {
        const result = mergeTransactions([], [makeUpsert()]);

        expect(result).toHaveLength(1);
        expect(result[0].id).toBe("txn_1");
        expect(result[0].amountPaise).toBe(2500);
    });

    test("updates an existing transaction with a newer version", () => {
        const result = mergeTransactions(
            [existingTransaction],
            [makeUpsert()]
        );

        expect(result).toHaveLength(1);
        expect(result[0].amountPaise).toBe(2500);
        expect(result[0].merchant).toBe("NEW MERCHANT");
    });

    test("ignores an older update", () => {
        const staleUpdate = makeUpsert({
            amount_minor: 500,
            updated_at: "2026-10-08T10:00:00Z",
        });

        const result = mergeTransactions(
            [existingTransaction],
            [staleUpdate]
        );

        expect(result).toEqual([existingTransaction]);
    });

    test("removes a transaction when a newer deletion marker arrives", () => {
        const deletion = {
            id: "txn_1",
            deleted: true,
            updated_at: "2026-10-10T10:00:00Z",
        };

        const result = mergeTransactions(
            [existingTransaction],
            [deletion]
        );

        expect(result).toEqual([]);
    });

    test("does not let an older update restore a deleted transaction", () => {
        const deletion = {
            id: "txn_1",
            deleted: true,
            updated_at: "2026-10-10T10:00:00Z",
        };

        const olderUpdate = makeUpsert({
            amount_minor: 500,
            updated_at: "2026-10-09T10:00:00Z",
        });

        const result = mergeTransactions(
            [existingTransaction],
            [deletion, olderUpdate]
        );

        expect(result).toEqual([]);
    });

    test("keeps the newest version when changes arrive out of order", () => {
        const olderUpdate = makeUpsert({
            amount_minor: 500,
            updated_at: "2026-10-09T10:00:00Z",
        });

        const newerUpdate = makeUpsert({
            amount_minor: 3000,
            updated_at: "2026-10-11T10:00:00Z",
        });

        const result = mergeTransactions(
            [existingTransaction],
            [newerUpdate, olderUpdate]
        );

        expect(result).toHaveLength(1);
        expect(result[0].amountPaise).toBe(3000);
    });

    test("ignores changes with missing IDs", () => {
        const result = mergeTransactions(
            [existingTransaction],
            [{ deleted: true, updated_at: "2026-10-10T10:00:00Z" }]
        );

        expect(result).toEqual([existingTransaction]);
    });

    test("ignores invalid upsert records", () => {
        const invalidUpsert = makeUpsert({ amount_minor: "not-an-amount" });

        const result = mergeTransactions([], [invalidUpsert]);

        expect(result).toEqual([]);
    });
});