
const API_URL = process.env.EXPO_PUBLIC_API_URL || "http://192.168.1.12:4010";

/**
 * Fetch all transactions from the mock API.
 *
 * The API uses cursor-based pagination.
 * Fetches pages until next_cursor is null.
 *
 * @returns {Promise<Array>} All raw transactions
 */

/**
 * Fetch with automatic retries for temporary server errors.
 */

async function fetchWithRetry(url, maxRetries = 3) {
    const timeoutMs = 10000;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        const controller = new AbortController();

        let timedOut = false;

        const timeout = setTimeout(() => {
            timedOut = true;
            controller.abort();
        }, timeoutMs);

        let response;

        try {
            response = await fetch(url, {
                signal: controller.signal,
            });
        } catch (error) {
            clearTimeout(timeout);

            const isLastAttempt = attempt === maxRetries;

            if (isLastAttempt) {
                throw new Error(
                    timedOut
                        ? "Request timed out after 10 seconds"
                        : `Network request failed: ${error.message}`
                );
            }

            const delay = 500 * Math.pow(2, attempt);

            console.log(
                `${timedOut ? "Request timed out" : "Network error"}. Retrying in ${delay}ms...`
            );

            await new Promise(resolve => setTimeout(resolve, delay));
            continue;
        } finally {
            clearTimeout(timeout);
        }

        if (response.ok) {
            return response;
        }

        // Never retry authentication errors.
        if (response.status === 401) {
            throw new Error("Unauthorized: Please sign in again.");
        }

        // Retry only temporary server errors and rate limits.
        const shouldRetry =
            response.status === 429 ||
            response.status >= 500;

        if (!shouldRetry || attempt === maxRetries) {
            throw new Error(`API error: ${response.status}`);
        }

        const retryAfter = response.headers.get("Retry-After");

        let delay = 500 * Math.pow(2, attempt);

        if (retryAfter) {
            const seconds = Number(retryAfter);

            if (Number.isFinite(seconds)) {
                delay = seconds * 1000;
            } else {
                const retryDate = Date.parse(retryAfter);

                if (!Number.isNaN(retryDate)) {
                    delay = Math.max(0, retryDate - Date.now());
                }
            }
        }

        console.log(
            `API returned ${response.status}. Retrying in ${delay}ms...`
        );

        await new Promise(resolve => setTimeout(resolve, delay));
    }

    throw new Error("Request failed after all retry attempts.");
}



/**
 * Fetch one page of transactions.
 */
export async function fetchTransactionsPage(cursor = null) {
    let url = `${API_URL}/v1/transactions?limit=100`;

    if (cursor) {
        url += `&cursor=${encodeURIComponent(cursor)}`;
    }

    const response = await fetchWithRetry(url);

    const data = await response.json();

    if (!Array.isArray(data.items)) {
        throw new Error("Invalid API response: transactions array not found");
    }

    if (!data.sync_token) {
        throw new Error("API response is missing sync_token");
    }

    return {
        transactions: data.items,
        nextCursor: data.next_cursor,
        syncToken: data.sync_token,
    };
}


/**
 * Fetch one page of incremental transaction changes.
 */
export async function fetchTransactionChangesPage(
    syncToken,
    cursor = null
) {
    if (!syncToken) {
        throw new Error("A sync token is required");
    }

    let url =
        `${API_URL}/v1/transactions/changes?since=${encodeURIComponent(syncToken)}&limit=100`;

    if (cursor) {
        url += `&cursor=${encodeURIComponent(cursor)}`;
    }

    const response = await fetchWithRetry(url);

    const data = await response.json();

    if (!Array.isArray(data.items)) {
        throw new Error("Invalid changes API response");
    }

    if (!data.sync_token) {
        throw new Error("Changes response is missing sync_token");
    }

    return {
        changes: data.items,
        nextCursor: data.next_cursor,
        syncToken: data.sync_token,
    };
}


export async function fetchAllTransactions() {
    const allTransactions = [];
    let cursor = null;
    let syncToken = null;

    while (true) {
        let url = `${API_URL}/v1/transactions?limit=100`;

        if (cursor) {
            url += `&cursor=${encodeURIComponent(cursor)}`;
        }

        const response = await fetchWithRetry(url);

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

        const response = await fetchWithRetry(url);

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
