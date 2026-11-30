import React, { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { View, Text, StyleSheet, ActivityIndicator, TouchableOpacity, FlatList, TextInput } from "react-native";
import { useRouter } from "expo-router";
import { syncTransactions } from "../src/services/transactionService";
import { buildMonths } from "../src/domain/buildMonth";
import MonthHeader from "../src/components/MonthHeader";
import TransactionRow from "../src/components/TransactionRow";
import { setTransactions as saveTransactions } from "../src/services/transactionStore";
import { initializeDatabase, saveSyncState, getSyncState } from "../src/db/database";
import { getAllTransactions } from "../src/db/transactionRepository";
import NetInfo from "@react-native-community/netinfo";

export default function TrackScreen() {
    const [transactions, setTransactions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [searchQuery, setSearchQuery] = useState("");
    const [debouncedSearchQuery, setDebouncedSearchQuery] = useState("");
    const [isOffline, setIsOffline] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [lastSyncedAt, setLastSyncedAt] = useState(null);
    const router = useRouter();
    const wasConnectedRef = useRef(null);
    const [isSyncing, setIsSyncing] = useState(false);
    const [syncWarning, setSyncWarning] = useState(null);

    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearchQuery(searchQuery);
        }, 250);

        return () => clearTimeout(timer);
    }, [searchQuery]);

    useEffect(() => {
        const unsubscribe = NetInfo.addEventListener((state) => {
            const isConnected =
                state.isConnected && state.isInternetReachable !== false;

            setIsOffline(!isConnected);

            // Sync only when the connection changes from offline to online.
            if (wasConnectedRef.current === false && isConnected) {
                console.log("Internet connection restored");
                loadTransactions();
            }

            wasConnectedRef.current = isConnected;
        });

        return () => {
            unsubscribe();
        };
    }, [loadTransactions]);

    const handleTransactionPress = useCallback(
        (id) => {
            router.push(`/transaction/${id}`);
        },
        [router]
    );

    const loadTransactions = useCallback(async () => {
        try {
            setError(null);
            setSyncWarning(null);

            await initializeDatabase();

            const savedSyncTime = await getSyncState("last_synced_at");
            setLastSyncedAt(savedSyncTime);

            const cachedTransactions = await getAllTransactions();
            console.log("Cached transactions:", cachedTransactions.length);

            setTransactions(cachedTransactions);
            saveTransactions(cachedTransactions);

            if (cachedTransactions.length === 0) {
                setLoading(true);
            }

            const networkState = await NetInfo.fetch();

            const isConnected =
                networkState.isConnected &&
                networkState.isInternetReachable !== false;

            if (!isConnected) {
                setIsOffline(true);
                console.log("Device is offline. Using cached transactions.");
                return;
            }


            setIsSyncing(true);

            try {
                await syncTransactions();
                console.log("Page-by-page sync finished");
            } finally {
                setIsSyncing(false);
            }

            console.log("Page-by-page sync finished");

            const updatedTransactions = await getAllTransactions();

            setTransactions(updatedTransactions);
            saveTransactions(updatedTransactions);

            setIsOffline(false);

            await saveSyncState("last_synced_at", new Date().toISOString());
            console.log("Last sync time saved");

            console.log("Transactions loaded:", updatedTransactions.length);

        } catch (err) {
            console.error("Transaction loading failed:", err);

            const cachedTransactions = await getAllTransactions();

            if (cachedTransactions.length === 0) {
                setError(err.message);
            } else {
                setTransactions(cachedTransactions);
                saveTransactions(cachedTransactions);
                setError(null);
                setSyncWarning(
                    "Sync couldn't finish. Showing saved transactions."
                );
            }
        } finally {
            setLoading(false);
        }
    }, []);

    const onRefresh = useCallback(async () => {
        setRefreshing(true);

        try {
            await loadTransactions();
        } finally {
            setRefreshing(false);
        }
    }, [loadTransactions]);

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
            {
                isOffline && (
                    <View style={styles.offlineBanner}>
                        <Text style={styles.offlineText}>
                            Offline · Showing saved transactions
                        </Text>
                    </View>
                )
            }
            {
                isSyncing && (
                    <Text style={styles.syncStatus}>
                        Syncing transactions...
                    </Text>
                )
            }
            {
                lastSyncedAt && (
                    <Text style={styles.lastSyncedText}>
                        Last updated:{" "}
                        {
                            new Date(lastSyncedAt).toLocaleTimeString("en-IN", {
                                hour: "numeric",
                                minute: "2-digit",
                                hour12: true,
                            })
                        }
                    </Text>
                )
            }
            {
                syncWarning && (
                    <Text style={styles.syncWarning}>
                        {syncWarning}
                    </Text>
                )
            }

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
                refreshing={refreshing}
                onRefresh={onRefresh}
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
    offlineBanner: {
        backgroundColor: "#FEF3C7",
        padding: 10,
        borderRadius: 8,
        marginBottom: 12,
    },

    offlineText: {
        color: "#92400E",
        fontSize: 13,
        fontWeight: "500",
    },
    lastSyncedText: {
        color: "#64748B",
        fontSize: 12,
        marginBottom: 10,
    },
    syncStatus: {
        color: "#2563EB",
        fontSize: 12,
        marginTop: 6,
        marginBottom: 8,
    },
    syncWarning: {
        color: "#D97706",
        fontSize: 12,
        marginTop: 6,
        marginBottom: 8,
    },
});
