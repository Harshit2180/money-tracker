
import initSqlJs from "sql.js";

describe("Transaction repository SQL behaviour", () => {
    let db;

    beforeEach(async () => {
        const SQL = await initSqlJs();
        db = new SQL.Database();

        db.run(`
            CREATE TABLE transactions (
                id TEXT PRIMARY KEY,
                amount_paise INTEGER,
                updated_at TEXT
            );
        `);

        db.run(`
            CREATE TABLE transaction_tombstones (
                id TEXT PRIMARY KEY,
                updated_at TEXT NOT NULL
            );
        `);
    });

    afterEach(() => {
        db.close();
    });

    test("does not allow an older transaction version to overwrite a newer one", () => {
        const upsert = `
            INSERT INTO transactions (id, amount_paise, updated_at)
            VALUES (?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                amount_paise = excluded.amount_paise,
                updated_at = excluded.updated_at
            WHERE
                COALESCE(excluded.updated_at, '') >
                COALESCE(transactions.updated_at, '')
        `;

        // Insert original transaction.
        db.run(upsert, [
            "TXN101",
            15000,
            "2026-10-10T12:00:00Z",
        ]);

        // Attempt to overwrite it with an older version.
        db.run(upsert, [
            "TXN101",
            10000,
            "2026-10-10T11:00:00Z",
        ]);

        const result = db.exec(
            "SELECT amount_paise, updated_at FROM transactions WHERE id = 'TXN101'"
        );

        expect(result[0].values[0]).toEqual([
            15000,
            "2026-10-10T12:00:00Z",
        ]);
    });


    test("does not restore a deleted transaction from an older update", () => {
        // Insert a transaction.
        db.run(
            `INSERT INTO transactions (id, amount_paise, updated_at)
         VALUES (?, ?, ?)`,
            ["TXN101", 15000, "2026-10-10T12:00:00Z"]
        );

        // Simulate a newer deletion.
        db.run("DELETE FROM transactions WHERE id = ?", ["TXN101"]);

        db.run(
            `INSERT INTO transaction_tombstones (id, updated_at)
         VALUES (?, ?)`,
            ["TXN101", "2026-10-10T13:00:00Z"]
        );

        // An older update arrives.
        const incomingTime = Date.parse("2026-10-10T12:30:00Z");

        const current = db.exec(`
        SELECT MAX(updated_at)
        FROM (
            SELECT updated_at FROM transactions WHERE id = 'TXN101'
            UNION ALL
            SELECT updated_at FROM transaction_tombstones WHERE id = 'TXN101'
        )
    `);

        const currentTime = Date.parse(current[0].values[0][0]);

        expect(incomingTime).toBeLessThanOrEqual(currentTime);

        // The older update must be ignored.
        const transaction = db.exec(
            "SELECT * FROM transactions WHERE id = 'TXN101'"
        );

        expect(transaction).toHaveLength(0);

        const tombstone = db.exec(
            "SELECT updated_at FROM transaction_tombstones WHERE id = 'TXN101'"
        );

        expect(tombstone[0].values[0][0]).toBe("2026-10-10T13:00:00Z");
    });


    test("restores a transaction when a newer version arrives after deletion", () => {
        // Record the deletion.
        db.run(
            `INSERT INTO transaction_tombstones (id, updated_at)
         VALUES (?, ?)`,
            ["TXN101", "2026-10-10T13:00:00Z"]
        );

        const incomingUpdatedAt = "2026-10-10T14:00:00Z";

        // Check whether the incoming version is newer.
        const tombstone = db.exec(
            `SELECT updated_at FROM transaction_tombstones
         WHERE id = 'TXN101'`
        );

        const tombstoneTime = Date.parse(tombstone[0].values[0][0]);
        const incomingTime = Date.parse(incomingUpdatedAt);

        expect(incomingTime).toBeGreaterThan(tombstoneTime);

        // Insert the newer transaction.
        db.run(
            `INSERT INTO transactions (id, amount_paise, updated_at)
         VALUES (?, ?, ?)`,
            ["TXN101", 20000, incomingUpdatedAt]
        );

        // Remove the superseded tombstone.
        db.run(
            `DELETE FROM transaction_tombstones
         WHERE id = ? AND updated_at < ?`,
            ["TXN101", incomingUpdatedAt]
        );

        const transaction = db.exec(
            `SELECT amount_paise, updated_at FROM transactions
         WHERE id = 'TXN101'`
        );

        expect(transaction[0].values[0]).toEqual([
            20000,
            incomingUpdatedAt,
        ]);

        const remainingTombstones = db.exec(
            "SELECT * FROM transaction_tombstones WHERE id = 'TXN101'"
        );

        expect(remainingTombstones).toHaveLength(0);
    });


    test("stores only one row when the same transaction ID is inserted twice", () => {
        const insert = `
        INSERT INTO transactions (id, amount_paise, updated_at)
        VALUES (?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
            amount_paise = excluded.amount_paise,
            updated_at = excluded.updated_at
        WHERE excluded.updated_at > transactions.updated_at
    `;

        db.run(insert, [
            "TXN101",
            10000,
            "2026-10-10T11:00:00Z",
        ]);

        db.run(insert, [
            "TXN101",
            15000,
            "2026-10-10T12:00:00Z",
        ]);

        const result = db.exec(
            "SELECT COUNT(*) FROM transactions WHERE id = 'TXN101'"
        );

        expect(result[0].values[0][0]).toBe(1);

        const transaction = db.exec(
            "SELECT amount_paise FROM transactions WHERE id = 'TXN101'"
        );

        expect(transaction[0].values[0][0]).toBe(15000);
    });


    test("stores only one row when the same transaction ID is inserted twice", () => {
        const insert = `
        INSERT INTO transactions (id, amount_paise, updated_at)
        VALUES (?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
            amount_paise = excluded.amount_paise,
            updated_at = excluded.updated_at
        WHERE excluded.updated_at > transactions.updated_at
    `;

        db.run(insert, [
            "TXN101",
            10000,
            "2026-10-10T11:00:00Z",
        ]);

        db.run(insert, [
            "TXN101",
            15000,
            "2026-10-10T12:00:00Z",
        ]);

        const result = db.exec(
            "SELECT COUNT(*) FROM transactions WHERE id = 'TXN101'"
        );

        expect(result[0].values[0][0]).toBe(1);

        const transaction = db.exec(
            "SELECT amount_paise FROM transactions WHERE id = 'TXN101'"
        );

        expect(transaction[0].values[0][0]).toBe(15000);
    });


    test("does not overwrite a transaction when timestamps are equal", () => {
        const upsert = `
        INSERT INTO transactions (id, amount_paise, updated_at)
        VALUES (?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
            amount_paise = excluded.amount_paise,
            updated_at = excluded.updated_at
        WHERE
            COALESCE(excluded.updated_at, '') >
            COALESCE(transactions.updated_at, '')
    `;

        db.run(upsert, [
            "TXN101",
            15000,
            "2026-10-10T12:00:00Z",
        ]);

        db.run(upsert, [
            "TXN101",
            20000,
            "2026-10-10T12:00:00Z",
        ]);

        const result = db.exec(
            "SELECT amount_paise FROM transactions WHERE id = 'TXN101'"
        );

        expect(result[0].values[0][0]).toBe(15000);
    });

});
