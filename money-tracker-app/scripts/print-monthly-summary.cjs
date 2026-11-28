const fs = require("node:fs");
const path = require("node:path");

const dataPath = path.resolve(
    __dirname,
    "../../data-audit/normalized-transactions.json"
);

const rawData = JSON.parse(fs.readFileSync(dataPath, "utf8"));
const transactions = Array.isArray(rawData)
    ? rawData
    : rawData.transactions;

if (!Array.isArray(transactions)) {
    throw new Error(
        "Expected normalized-transactions.json to contain an array of transactions."
    );
}

function getIstMonthKey(date) {
    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
        return null;
    }

    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
    }).formatToParts(parsedDate);

    const year = parts.find((part) => part.type === "year").value;
    const month = parts.find((part) => part.type === "month").value;

    return `${year}-${month}`;
}

const may2026NonTransferDebits = transactions.filter((transaction) => {
    const month = getIstMonthKey(transaction.date);

    return (
        month === "2026-05" &&
        transaction.direction === "debit" &&
        transaction.isInternalTransfer === false
    );
});

console.log(
    "May 2026 non-transfer debits:",
    JSON.stringify(
        may2026NonTransferDebits.map((transaction) => ({
            id: transaction.id,
            merchant: transaction.merchant,
            amountMinor: transaction.amountMinor,
            status: transaction.status,
            isInternalTransfer: transaction.isInternalTransfer,
        })),
        null,
        2
    )
);

console.log("\nFlagged internal-transfer debits, May–October 2026:");

for (const transaction of transactions) {
    const month = getIstMonthKey(transaction.date);

    if (
        transaction.isInternalTransfer === true &&
        transaction.direction === "debit" &&
        month >= "2026-05" &&
        month <= "2026-10"
    ) {
        console.log(
            JSON.stringify(
                {
                    id: transaction.id,
                    merchant: transaction.merchant,
                    amountMinor: transaction.amountMinor,
                    direction: transaction.direction,
                    isInternalTransfer: transaction.isInternalTransfer,
                    counterparty: transaction.counterparty,
                },
                null,
                2
            )
        );
    }
}

const transferTotals = new Map();

for (const transaction of transactions) {
    if (transaction.status?.toLowerCase() !== "posted") continue;
    if (transaction.isInternalTransfer !== true) continue;

    const month = getIstMonthKey(transaction.date);
    const amountPaise = transaction.amountMinor;

    if (!month || !Number.isSafeInteger(amountPaise)) continue;

    if (!transferTotals.has(month)) {
        transferTotals.set(month, {
            debitPaise: 0,
            creditPaise: 0,
            count: 0,
        });
    }

    const totals = transferTotals.get(month);

    if (transaction.direction === "debit") {
        totals.debitPaise += amountPaise;
    } else if (transaction.direction === "credit") {
        totals.creditPaise += amountPaise;
    }

    totals.count += 1;
}

console.log("\nInternal transfer totals:");
for (const [month, totals] of [...transferTotals.entries()].sort()) {
    console.log(
        `${month} | ` +
        `Debits: ₹${(totals.debitPaise / 100).toFixed(2)} | ` +
        `Credits: ₹${(totals.creditPaise / 100).toFixed(2)} | ` +
        `Count: ${totals.count}`
    );
}

const summaries = new Map();

for (const transaction of transactions) {
    if (transaction.status?.toLowerCase() !== "posted") continue;
    // if (transaction.isInternalTransfer === true) continue;

    const month = getIstMonthKey(transaction.date);
    const amountPaise = transaction.amountMinor;

    if (!month || !Number.isSafeInteger(amountPaise)) continue;

    if (!summaries.has(month)) {
        summaries.set(month, {
            month,
            incomePaise: 0,
            expensePaise: 0,
            transactionCount: 0,
        });
    }

    const summary = summaries.get(month);

    if (transaction.direction === "credit") {
        summary.incomePaise += amountPaise;
    } else if (transaction.direction === "debit") {
        summary.expensePaise += amountPaise;
    } else {
        continue;
    }

    summary.transactionCount += 1;
}

const sortedSummaries = [...summaries.values()].sort((a, b) =>
    a.month.localeCompare(b.month)
);

for (const summary of sortedSummaries) {
    const netPaise = summary.incomePaise - summary.expensePaise;

    console.log(
        `${summary.month} | ` +
        `Income: ₹${(summary.incomePaise / 100).toFixed(2)} | ` +
        `Expenses: ₹${(summary.expensePaise / 100).toFixed(2)} | ` +
        `Net: ₹${(netPaise / 100).toFixed(2)} | ` +
        `Transactions: ${summary.transactionCount}`
    );
}