import { toIstMonthKey } from "./date";
import { isOwnTransfer } from "./isOwnTransfer";

/**
 * Summarize posted transactions for one IST calendar month.
 * Amounts are returned as integer paise.
 */
export function monthSummary(transactions, month) {
    let incomePaise = 0;
    let expensePaise = 0;
    let transactionCount = 0;

    for (const transaction of transactions) {
        if (!transaction || typeof transaction !== "object") {
            continue;
        }

        if (transaction.status !== "posted") {
            continue;
        }

        if (isOwnTransfer(transaction)) {
            continue;
        }

        if (toIstMonthKey(transaction.occurredAt) !== month) {
            continue;
        }

        if (!Number.isSafeInteger(transaction.amountPaise)) {
            continue;
        }

        if (transaction.direction === "credit") {
            incomePaise += transaction.amountPaise;
        } else if (transaction.direction === "debit") {
            expensePaise += transaction.amountPaise;
        } else {
            continue;
        }

        transactionCount += 1;
    }

    return {
        month,
        incomePaise,
        expensePaise,
        netPaise: incomePaise - expensePaise,
        transactionCount,
    };
}