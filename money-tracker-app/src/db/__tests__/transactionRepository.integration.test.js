
import initSqlJs from "sql.js";

import { getDatabase } from "../database";

import {
    saveTransactionPage,
    getAllTransactions,
    applyTransactionChanges,
} from "../transactionRepository";

jest.mock("../database", () => ({
    getDatabase: jest.fn(),
}));

describe("Actual transaction repository integration tests", () => {
    let sqlDb;

    beforeEach(async () => {
        const SQL = await initSqlJs();
        sqlDb = new SQL.Database();

        sqlDb.run(`
            CREATE TABLE transactions (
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

            CREATE TABLE sync_state (
                key TEXT PRIMARY KEY NOT NULL,
                value TEXT NOT NULL
            );

            CREATE TABLE transaction_tombstones (
                id TEXT PRIMARY KEY NOT NULL,
                updated_at TEXT NOT NULL
            );
        `);

        const adapter = {
            runAsync: async (query, params = []) => {
                sqlDb.run(query, params);
            },

            getFirstAsync: async (query, params = []) => {
                const result = sqlDb.exec(query, params);

                if (!result.length || !result[0].values.length) {
                    return null;
                }

                const { columns, values } = result[0];

                return Object.fromEntries(
                    columns.map((column, index) => [
                        column,
                        values[0][index],
                    ])
                );
            },

            getAllAsync: async (query, params = []) => {
                const result = sqlDb.exec(query, params);

                if (!result.length) return [];

                const { columns, values } = result[0];

                return values.map(row =>
                    Object.fromEntries(
                        columns.map((column, index) => [
                            column,
                            row[index],
                        ])
                    )
                );
            },

            withTransactionAsync: async (callback) => {
                sqlDb.run("BEGIN TRANSACTION");

                try {
                    await callback();
                    sqlDb.run("COMMIT");
                } catch (error) {
                    sqlDb.run("ROLLBACK");
                    throw error;
                }
            },
        };

        getDatabase.mockResolvedValue(adapter);
    });

    afterEach(() => {
        sqlDb.close();
        jest.clearAllMocks();
    });

    test("persists transactions and keeps the newest version", async () => {
        const olderTransaction = {
            id: "TXN101",
            accountId: "ACC001",
            amountPaise: 10000,
            currency: "INR",
            direction: "debit",
            merchant: "Amazon",
            originalMerchant: "Amazon",
            category: "SHOPPING",
            status: "POSTED",
            occurredAt: "2026-10-10T10:00:00.000Z",
            updatedAt: "2026-10-10T11:00:00.000Z",
            rawData: {},
        };

        const newerTransaction = {
            ...olderTransaction,
            amountPaise: 15000,
            updatedAt: "2026-10-10T12:00:00.000Z",
        };

        await saveTransactionPage(
            [olderTransaction],
            "cursor-1",
            "TOKEN_FULL",
            false
        );

        await saveTransactionPage(
            [newerTransaction],
            "cursor-2",
            "TOKEN_FULL",
            false
        );

        // An older version arrives after the newer version.
        await saveTransactionPage(
            [olderTransaction],
            "cursor-3",
            "TOKEN_FULL",
            false
        );

        const transactions = await getAllTransactions();

        expect(transactions).toHaveLength(1);
        expect(transactions[0].id).toBe("TXN101");
        expect(transactions[0].amountPaise).toBe(15000);
        expect(transactions[0].updatedAt).toBe(
            "2026-10-10T12:00:00.000Z"
        );
    });

    test("deletes transactions, blocks stale updates, and accepts newer updates", async () => {
        const transaction = {
            id: "TXN201",
            account_id: "ACC001",
            amount_minor: 15000,
            currency: "INR",
            direction: "debit",
            merchant: "Amazon",
            category: "SHOPPING",
            status: "POSTED",
            occurred_at: "2026-10-10T10:00:00.000Z",
            updated_at: "2026-10-10T12:00:00.000Z",
        };

        // 1. Insert the original transaction.
        await applyTransactionChanges(
            [transaction],
            null,
            "TOKEN_FULL",
            "TOKEN_1",
            true
        );

        expect(await getAllTransactions()).toHaveLength(1);

        // 2. Delete the transaction.
        await applyTransactionChanges(
            [{
                id: "TXN201",
                updated_at: "2026-10-10T13:00:00.000Z",
                deleted: true,
            }],
            null,
            "TOKEN_1",
            "TOKEN_2",
            true
        );

        expect(await getAllTransactions()).toHaveLength(0);

        // 3. An older update must not restore the deleted transaction.
        await applyTransactionChanges(
            [{
                ...transaction,
                updated_at: "2026-10-10T12:30:00.000Z",
            }],
            null,
            "TOKEN_2",
            "TOKEN_3",
            true
        );

        expect(await getAllTransactions()).toHaveLength(0);

        // 4. A newer update should restore the transaction.
        await applyTransactionChanges(
            [{
                ...transaction,
                amount_minor: 20000,
                updated_at: "2026-10-10T14:00:00.000Z",
            }],
            null,
            "TOKEN_3",
            "TOKEN_4",
            true
        );

        const transactions = await getAllTransactions();

        expect(transactions).toHaveLength(1);
        expect(transactions[0].id).toBe("TXN201");
        expect(transactions[0].amountPaise).toBe(20000);

        // 5. The old tombstone should be removed.
        const tombstones = sqlDb.exec(
            "SELECT * FROM transaction_tombstones WHERE id = 'TXN201'"
        );

        expect(tombstones).toHaveLength(0);
    });

    test("rolls back transactions and sync state when a page fails", async () => {
        const validTransaction = {
            id: "TXN301",
            accountId: "ACC001",
            amountPaise: 10000,
            currency: "INR",
            direction: "debit",
            merchant: "Amazon",
            originalMerchant: "Amazon",
            category: "SHOPPING",
            status: "POSTED",
            occurredAt: "2026-10-10T10:00:00.000Z",
            updatedAt: "2026-10-10T11:00:00.000Z",
            rawData: {},
        };

        const invalidTransaction = {
            ...validTransaction,
            id: "TXN302",
            occurredAt: "invalid-date",
        };

        await expect(
            saveTransactionPage(
                [validTransaction, invalidTransaction],
                "cursor-failed",
                "TOKEN_FAILED",
                false
            )
        ).rejects.toThrow();

        const transactions = await getAllTransactions();

        expect(transactions).toHaveLength(0);

        const syncState = sqlDb.exec(
            "SELECT * FROM sync_state"
        );

        expect(syncState).toHaveLength(0);
    });

    test("rolls back transactions and sync state when a page fails", async () => {
        const validTransaction = {
            id: "TXN301",
            accountId: "ACC001",
            amountPaise: 10000,
            currency: "INR",
            direction: "debit",
            merchant: "Amazon",
            originalMerchant: "Amazon",
            category: "SHOPPING",
            status: "POSTED",
            occurredAt: "2026-10-10T10:00:00.000Z",
            updatedAt: "2026-10-10T11:00:00.000Z",
            rawData: {},
        };

        const invalidTransaction = {
            ...validTransaction,
            id: "TXN302",
            occurredAt: "invalid-date",
        };

        await expect(
            saveTransactionPage(
                [validTransaction, invalidTransaction],
                "cursor-failed",
                "TOKEN_FAILED",
                false
            )
        ).rejects.toThrow();

        const transactions = await getAllTransactions();

        expect(transactions).toHaveLength(0);

        const syncState = sqlDb.exec(
            "SELECT * FROM sync_state"
        );

        expect(syncState).toHaveLength(0);
    });
});
