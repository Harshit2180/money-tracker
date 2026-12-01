
import {
    syncTransactions,
    normaliseTransactionPage,
} from "../transactionService";

import {
    fetchTransactionsPage,
    fetchTransactionChangesPage,
} from "../../api/transactions";

import {
    saveTransactionPage,
    applyTransactionChanges,
} from "../../db/transactionRepository";

import { getSyncState } from "../../db/database";

jest.mock("../../api/transactions", () => ({
    fetchAllTransactions: jest.fn(),
    fetchTransactionChanges: jest.fn(),
    fetchTransactionsPage: jest.fn(),
    fetchTransactionChangesPage: jest.fn(),
}));

jest.mock("../../db/transactionRepository", () => ({
    saveTransactionPage: jest.fn(),
    applyTransactionChanges: jest.fn(),
}));

jest.mock("../../db/database", () => ({
    getSyncState: jest.fn(),
}));

describe("Transaction synchronization integration tests", () => {
    beforeEach(() => {
        jest.clearAllMocks();

        // Simulate an already completed full sync.
        getSyncState.mockImplementation(async (key) => {
            const state = {
                full_sync_complete: "true",
                full_sync_token: "TOKEN_FULL",
                changes_in_progress: "false",
            };

            return state[key] ?? null;
        });

        fetchTransactionChangesPage.mockResolvedValue({
            changes: [],
            nextCursor: null,
            syncToken: "TOKEN_AFTER",
        });

        applyTransactionChanges.mockResolvedValue(0);
    });

    test("starts incremental synchronization after full sync", async () => {
        await syncTransactions();

        expect(fetchTransactionChangesPage).toHaveBeenCalledWith(
            "TOKEN_FULL",
            null
        );

        expect(applyTransactionChanges).toHaveBeenCalledWith(
            [],
            null,
            "TOKEN_FULL",
            "TOKEN_AFTER",
            true
        );
    });



    test("preserves saved pages and resumes after a server failure", async () => {
        let fullSyncComplete = false;
        let savedCursor = null;
        let savedToken = null;

        getSyncState.mockImplementation(async (key) => {
            const state = {
                full_sync_complete: fullSyncComplete ? "true" : "false",
                full_sync_cursor: savedCursor,
                full_sync_token: savedToken,
            };

            return state[key] ?? null;
        });

        // First attempt: page 1 succeeds, page 2 fails.
        fetchTransactionsPage
            .mockResolvedValueOnce({
                transactions: [],
                nextCursor: "cursor-page-2",
                syncToken: "TOKEN_FULL",
            })
            .mockRejectedValueOnce(new Error("Server unavailable"));

        // Simulate the repository persisting the successful page.
        saveTransactionPage.mockImplementationOnce(
            async (transactions, cursor, token, isComplete) => {
                savedCursor = cursor;
                savedToken = token;
                fullSyncComplete = isComplete;
            }
        );

        await expect(syncTransactions()).rejects.toThrow(
            "Server unavailable"
        );

        expect(saveTransactionPage).toHaveBeenCalledTimes(1);
        expect(fetchTransactionsPage).toHaveBeenCalledTimes(2);

        // Second attempt: resume from page 2.
        fetchTransactionsPage.mockResolvedValueOnce({
            transactions: [],
            nextCursor: null,
            syncToken: "TOKEN_FULL",
        });

        saveTransactionPage.mockImplementationOnce(
            async (transactions, cursor, token, isComplete) => {
                savedCursor = cursor;
                savedToken = token;
                fullSyncComplete = isComplete;
            }
        );

        await syncTransactions();

        expect(fetchTransactionsPage).toHaveBeenCalledTimes(3);

        // The third request must resume from the saved cursor.
        expect(fetchTransactionsPage).toHaveBeenLastCalledWith(
            "cursor-page-2"
        );

        expect(fullSyncComplete).toBe(true);
        expect(fetchTransactionChangesPage).toHaveBeenCalledTimes(1);
    });



    test("normalises duplicate IDs without losing their versions", () => {
        const rawTransactions = [
            {
                id: "TXN101",
                account_id: "ACC001",
                amount_minor: 10000,
                direction: "debit",
                occurred_at: "2026-10-10T10:00:00Z",
                updated_at: "2026-10-10T11:00:00Z",
                merchant: "Amazon",
                status: "POSTED",
            },
            {
                id: "TXN101",
                account_id: "ACC001",
                amount_minor: 15000,
                direction: "debit",
                occurred_at: "2026-10-10T10:00:00Z",
                updated_at: "2026-10-10T12:00:00Z",
                merchant: "Amazon",
                status: "POSTED",
            },
        ];

        const result = normaliseTransactionPage(rawTransactions);

        expect(result.transactions).toHaveLength(2);
        expect(result.transactions[0].id).toBe("TXN101");
        expect(result.transactions[1].id).toBe("TXN101");
        expect(result.transactions[1].amountPaise).toBe(15000);
        expect(result.rejected).toHaveLength(0);
    });

    test("passes older versions to repository without changing their order", async () => {
        getSyncState.mockImplementation(async (key) => {
            const state = {
                full_sync_complete: "false",
                full_sync_cursor: null,
                full_sync_token: "TOKEN_FULL"
            };

            return state[key] ?? null;
        });

        fetchTransactionsPage.mockResolvedValueOnce({
            transactions: [
                {
                    id: "TXN101",
                    account_id: "ACC001",
                    amount_minor: 10000,
                    direction: "debit",
                    occurred_at: "2026-10-10T10:00:00Z",
                    updated_at: "2026-10-10T11:00:00Z",
                    merchant: "Amazon",
                    status: "POSTED",
                },
                {
                    id: "TXN101",
                    account_id: "ACC001",
                    amount_minor: 15000,
                    direction: "debit",
                    occurred_at: "2026-10-10T10:00:00Z",
                    updated_at: "2026-10-10T12:00:00Z",
                    merchant: "Amazon",
                    status: "POSTED",
                },
            ],
            nextCursor: null,
            syncToken: "TOKEN_FULL",
        });

        await syncTransactions();

        const savedTransactions = saveTransactionPage.mock.calls[0][0];

        expect(savedTransactions).toHaveLength(2);
        expect(savedTransactions[0].updatedAt).toBe(
            "2026-10-10T11:00:00.000Z"
        );
        expect(savedTransactions[1].updatedAt).toBe(
            "2026-10-10T12:00:00.000Z"
        );
    });

    test("reuses the same promise for simultaneous sync requests", async () => {
        let resolveChanges;

        fetchTransactionChangesPage.mockImplementation(
            () =>
                new Promise((resolve) => {
                    resolveChanges = resolve;
                })
        );

        const firstSync = syncTransactions();
        const secondSync = syncTransactions();

        // Both calls should return the same promise.
        expect(firstSync).toBe(secondSync);

        // Wait for the async sync flow to reach the API request.
        await new Promise((resolve) => setImmediate(resolve));

        // Only one incremental request should be made.
        expect(fetchTransactionChangesPage).toHaveBeenCalledTimes(1);

        resolveChanges({
            changes: [],
            nextCursor: null,
            syncToken: "TOKEN_AFTER",
        });

        await Promise.all([firstSync, secondSync]);
    });
});
