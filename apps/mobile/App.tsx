import React, { type ReactElement } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AppWebViewShell } from "./src/components/AppWebViewShell";

export default function App(): ReactElement {
  return (
    <SafeAreaProvider>
      <AppWebViewShell />
    </SafeAreaProvider>
  );
}
