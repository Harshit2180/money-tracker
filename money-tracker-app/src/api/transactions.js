
const API_URL = "http://192.168.1.12:4010";

/**
 * Fetch all transactions from the mock API.
 *
 * The API uses cursor-based pagination.
 * Fetches pages until next_cursor is null.
 *
 * @returns {Promise<Array>} All raw transactions
 */
export async function fetchAllTransactions() {
    const allTransactions = [];
    let cursor = null;
    let syncToken = null;

    while (true) {
        let url = `${API_URL}/v1/transactions?limit=100`;

        if (cursor) {
            url += `&cursor=${encodeURIComponent(cursor)}`;
        }

        const response = await fetch(url);

        if (!response.ok) {
            throw new Error(`API error: ${response.status}`);
        }

        const data = await response.json();

        if (!Array.isArray(data.items)) {
            throw new Error("Invalid API response: transactions array not found");
        }

        if (!data.sync_token) {
            throw new Error("API response is missing sync_token");
        }

        allTransactions.push(...data.items);

        syncToken = data.sync_token;
        cursor = data.next_cursor;

        if (!cursor) {
            break;
        }
    }

    return {
        transactions: allTransactions,
        syncToken,
    };
}



/**
 * Fetch all incremental changes since the supplied sync token.
 *
 * Returns:
 * {
 *   changes: [],
 *   syncToken: "..."
 * }
 */
export async function fetchTransactionChanges(initialSyncToken) {
    if (!initialSyncToken) {
        throw new Error("A sync token is required");
    }

    const allChanges = [];
    let cursor = null;
    let syncToken = initialSyncToken;

    while (true) {
        let url =
            `${API_URL}/v1/transactions/changes?since=${encodeURIComponent(initialSyncToken)}&limit=100`;

        if (cursor) {
            url += `&cursor=${encodeURIComponent(cursor)}`;
        }

        const response = await fetch(url);

        if (!response.ok) {
            throw new Error(`Changes API error: ${response.status}`);
        }

        const data = await response.json();

        if (!Array.isArray(data.items)) {
            throw new Error("Invalid changes API response");
        }

        if (!data.sync_token) {
            throw new Error("Changes response is missing sync_token");
        }

        allChanges.push(...data.items);

        syncToken = data.sync_token;
        cursor = data.next_cursor;

        if (!cursor) {
            break;
        }
    }

    return {
        changes: allChanges,
        syncToken,
    };
}
