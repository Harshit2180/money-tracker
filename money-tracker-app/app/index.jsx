
import React, { useEffect, useState, useCallback, useMemo } from "react";
import {
    View,
    Text,
    StyleSheet,
    ActivityIndicator,
    TouchableOpacity,
    FlatList,
    TextInput
} from "react-native";
import { useRouter } from "expo-router";
import { getTransactions } from "../src/services/transactionService";
import { buildMonths } from "../src/domain/buildMonth";
import MonthHeader from "../src/components/MonthHeader";
import TransactionRow from "../src/components/TransactionRow";
import { setTransactions as saveTransactions } from "../src/services/transactionStore";

export default function TrackScreen() {
    const [transactions, setTransactions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [searchQuery, setSearchQuery] = useState("");
    const [debouncedSearchQuery, setDebouncedSearchQuery] = useState("");
    const router = useRouter();

    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearchQuery(searchQuery);
        }, 250);

        return () => clearTimeout(timer);
    }, [searchQuery]);

    const handleTransactionPress = useCallback(
        (id) => {
            router.push(`/transaction/${id}`);
        },
        [router]
    );

    const loadTransactions = useCallback(async () => {
        try {
            setLoading(true);
            setError(null);
            
            const data = await getTransactions();
            setTransactions(data.transactions);
            saveTransactions(data.transactions);

            console.log("Transactions loaded:", data.transactions.length);
        } catch (err) {
            console.error("Transaction loading failed:", err);
            setError(err.message || "Something went wrong");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadTransactions();
    }, [loadTransactions]);

    const months = useMemo(() => {
        return buildMonths(transactions);
    }, [transactions]);

    const listData = useMemo(() => {
        const items = [];

        months.forEach((monthGroup) => {
            items.push({
                type: "month",
                id: `month-${monthGroup.month}`,
                month: monthGroup.month,
                spentPaise: monthGroup.spentPaise,
                earnedPaise: monthGroup.earnedPaise,
            });

            monthGroup.transactions.forEach((transaction) => {
                items.push({
                    type: "transaction",
                    id: transaction.id,
                    transaction,
                });
            });
        });

        return items;
    }, [months]);

    const filteredListData = useMemo(() => {
        const query = debouncedSearchQuery.trim().toLowerCase();

        if (!query) {
            return listData;
        }

        const filteredItems = [];

        months.forEach((monthGroup) => {
            const matchingTransactions = monthGroup.transactions.filter(
                (transaction) =>
                    (transaction.merchant || "")
                        .toLowerCase()
                        .includes(query)
            );

            // Only show a month header if it has matching transactions.
            if (matchingTransactions.length > 0) {
                filteredItems.push({
                    type: "month",
                    id: `month-${monthGroup.month}`,
                    month: monthGroup.month,
                    spentPaise: monthGroup.spentPaise,
                    earnedPaise: monthGroup.earnedPaise,
                });

                matchingTransactions.forEach((transaction) => {
                    filteredItems.push({
                        type: "transaction",
                        id: transaction.id,
                        transaction,
                    });
                });
            }
        });

        return filteredItems;
    }, [debouncedSearchQuery, months, listData]);

    if (loading) {
        return (
            <View style={styles.center}>
                <ActivityIndicator size="large" color="#2563EB" />
                <Text style={styles.message}>Loading transactions...</Text>
            </View>
        );
    }

    if (error) {
        return (
            <View style={styles.center}>
                <Text style={styles.error}>{error}</Text>

                <TouchableOpacity style={styles.button} onPress={loadTransactions}>
                    <Text style={styles.buttonText}>Retry</Text>
                </TouchableOpacity>
            </View>
        );
    }

    if (transactions.length === 0) {
        return (
            <View style={styles.center}>
                <Text style={styles.heading}>No transactions yet</Text>
                <Text style={styles.message}>
                    Your transactions will appear here.
                </Text>
            </View>
        );
    }


    return (
        <View style={styles.container}>
            <Text style={styles.heading}>Track</Text>
            <Text style={styles.subtitle}>
                Your transaction history
            </Text>

            <TextInput
                style={styles.searchInput}
                placeholder="Search by merchant..."
                placeholderTextColor="#94A3B8"
                value={searchQuery}
                onChangeText={setSearchQuery}
                autoCapitalize="none"
                autoCorrect={false}
            />

            <FlatList
                data={filteredListData}
                keyExtractor={(item) => item.id}
                renderItem={({ item }) => {
                    if (item.type === "month") {
                        return (
                            <MonthHeader
                                month={item.month}
                                spentPaise={item.spentPaise}
                                earnedPaise={item.earnedPaise}
                            />
                        );
                    }

                    return (
                        <TransactionRow
                            transaction={item.transaction}
                            onPress={handleTransactionPress}
                        />
                    );
                }}
                ListEmptyComponent={
                    <View style={styles.emptyContainer}>
                        <Text style={styles.emptyTitle}>
                            No transactions found
                        </Text>

                        <Text style={styles.emptyMessage}>
                            Try searching with a different merchant name.
                        </Text>
                    </View>
                }
                contentContainerStyle={styles.listContent}
                showsVerticalScrollIndicator={false}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: "#F8FAFC",
        padding: 20,
    },
    center: {
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
        padding: 24,
    },
    heading: {
        fontSize: 28,
        fontWeight: "bold",
        color: "#0F172A",
    },
    subtitle: {
        fontSize: 16,
        color: "#64748B",
        marginTop: 6,
    },
    message: {
        marginTop: 12,
        color: "#475569",
    },
    error: {
        color: "#DC2626",
        textAlign: "center",
    },
    button: {
        backgroundColor: "#2563EB",
        paddingVertical: 14,
        paddingHorizontal: 24,
        borderRadius: 8,
        marginTop: 24,
    },
    buttonText: {
        color: "#FFFFFF",
        fontWeight: "600",
    },
    listContent: {
        paddingBottom: 24,
    },
    searchInput: {
        backgroundColor: "#FFFFFF",
        borderWidth: 1,
        borderColor: "#E2E8F0",
        borderRadius: 10,
        paddingHorizontal: 16,
        paddingVertical: 12,
        fontSize: 15,
        color: "#0F172A",
        marginTop: 20,
        marginBottom: 12,
    },
    emptyContainer: {
        alignItems: "center",
        paddingVertical: 40,
        paddingHorizontal: 20,
    },
    emptyTitle: {
        fontSize: 17,
        fontWeight: "600",
        color: "#0F172A",
    },
    emptyMessage: {
        fontSize: 14,
        color: "#64748B",
        marginTop: 8,
        textAlign: "center",
    },
});
