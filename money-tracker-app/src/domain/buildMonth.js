
import { toIstMonthKey } from "./date";
import { monthSummary } from "./monthSummary";

export function buildMonths(transactions) {
    const transactionsByMonth = new Map();

    // Group transactions by IST month.
    for (const transaction of transactions) {
        const month = toIstMonthKey(transaction.occurredAt);

        if (!month) continue;

        if (!transactionsByMonth.has(month)) {
            transactionsByMonth.set(month, []);
        }

        transactionsByMonth.get(month).push(transaction);
    }

    // Calculate totals and prepare each month's data.
    const months = Array.from(transactionsByMonth.entries()).map(
        ([month, monthTransactions]) => {
            const summary = monthSummary(transactions, month);

            return {
                month,
                transactions: monthTransactions,
                spentPaise: summary.expensePaise,
                earnedPaise: summary.incomePaise,
            };
        }
    );

    // Newest month first.
    months.sort((a, b) => b.month.localeCompare(a.month));

    return months;
}
