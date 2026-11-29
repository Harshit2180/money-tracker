import { Stack } from "expo-router";

export default function RootLayout() {
    return (
        <Stack>
            <Stack.Screen
                name="index"
                options={{ headerShown: false }}
            />
            <Stack.Screen
                name="transaction/[id]"
                options={{ title: "Transaction Details" }}
            />
        </Stack>
    );
}