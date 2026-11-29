
import React from "react";
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
} from "react-native";
import { useLocalSearchParams, Stack } from "expo-router";
import { isOwnTransfer } from "../../src/domain/isOwnTransfer";
import { getTransactionById } from "../../src/services/transactionStore";

const currencyFormatter = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
});

export default function TransactionDetailScreen() {
    const { id } = useLocalSearchParams();

    const transaction = getTransactionById(
        Array.isArray(id) ? id[0] : id
    );

    if (!transaction) {
        return (
            <View style={styles.center}>
                <Text style={styles.error}>
                    Transaction not found.
                </Text>
            </View>
        );
    }

    const isCredit = transaction.direction === "credit";
    const isTransfer = isOwnTransfer(transaction);

    const amount = currencyFormatter.format(
        transaction.amountPaise / 100
    );

    const date = new Date(transaction.occurredAt);

    const formattedDate = date.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "long",
        year: "numeric",
        timeZone: "Asia/Kolkata",
    });

    const formattedTime = date.toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
        timeZone: "Asia/Kolkata",
    });

    const rawData = transaction.rawData || {};

    return (
        <>
            <Stack.Screen options={{ title: "Transaction Details" }} />

            <ScrollView
                style={styles.container}
                contentContainerStyle={styles.content}
            >
                <View style={styles.amountCard}>
                    <Text style={styles.merchant}>
                        {transaction.merchant || "Unknown merchant"}
                    </Text>

                    <Text
                        style={[
                            styles.amount,
                            isCredit ? styles.credit : styles.debit,
                        ]}
                    >
                        {isCredit ? "+" : "-"} {amount}
                    </Text>

                    <Text style={styles.date}>
                        {formattedDate} · {formattedTime}
                    </Text>
                </View>

                <View style={styles.card}>
                    <Text style={styles.sectionTitle}>
                        Transaction Information
                    </Text>

                    <DetailRow label="Transaction ID" value={transaction.id} />
                    <DetailRow label="Account ID" value={transaction.accountId} />
                    <DetailRow label="Type" value={transaction.direction} />
                    <DetailRow
                        label="Transaction classification"
                        value={isTransfer ? "Own Account Transfer" : "Regular Transaction"}
                    />
                    <DetailRow label="Status" value={transaction.status} />
                    <DetailRow label="Category" value={transaction.category || "Not available"} />
                    <DetailRow label="Currency" value={transaction.currency} />
                    <DetailRow label="Original merchant" value={transaction.originalMerchant || "Not available"} />
                    <DetailRow label="Updated at" value={transaction.updatedAt || "Not available"} />
                </View>

                <View style={styles.card}>
                    <Text style={styles.sectionTitle}>
                        Additional Information
                    </Text>

                    {Object.entries(rawData).length > 0 ? (
                        Object.entries(rawData).map(([key, value]) => (
                            <DetailRow
                                key={key}
                                label={key}
                                value={
                                    value === null || value === undefined
                                        ? "Not available"
                                        : typeof value === "object"
                                            ? JSON.stringify(value)
                                            : String(value)
                                }
                            />
                        ))
                    ) : (
                        <Text style={styles.missing}>
                            No additional information available.
                        </Text>
                    )}
                </View>
            </ScrollView>
        </>
    );
}

function DetailRow({ label, value }) {
    return (
        <View style={styles.row}>
            <Text style={styles.label}>{label}</Text>
            <Text style={styles.value}>{String(value)}</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: "#F8FAFC",
    },
    content: {
        padding: 16,
        paddingBottom: 32,
    },
    center: {
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
        padding: 24,
    },
    amountCard: {
        backgroundColor: "#FFFFFF",
        borderRadius: 16,
        padding: 24,
        alignItems: "center",
        marginBottom: 16,
        elevation: 2,
    },
    merchant: {
        fontSize: 18,
        fontWeight: "600",
        color: "#0F172A",
        textAlign: "center",
    },
    amount: {
        fontSize: 32,
        fontWeight: "bold",
        marginTop: 16,
    },
    credit: {
        color: "#16A34A",
    },
    debit: {
        color: "#DC2626",
    },
    date: {
        color: "#64748B",
        marginTop: 12,
        fontSize: 14,
    },
    card: {
        backgroundColor: "#FFFFFF",
        borderRadius: 16,
        padding: 20,
        marginBottom: 16,
        elevation: 2,
    },
    sectionTitle: {
        fontSize: 17,
        fontWeight: "bold",
        color: "#0F172A",
        marginBottom: 12,
    },
    row: {
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: "#E2E8F0",
    },
    label: {
        fontSize: 13,
        color: "#64748B",
        marginBottom: 5,
        textTransform: "capitalize",
    },
    value: {
        fontSize: 14,
        color: "#0F172A",
    },
    missing: {
        color: "#64748B",
        fontSize: 14,
    },
    error: {
        color: "#DC2626",
        fontSize: 16,
    },
});
