import { StatusBar } from "expo-status-bar";
import React, { useCallback, useEffect, useRef, useState, type ReactElement } from "react";
import {
  BackHandler,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { WebView, type WebViewMessageEvent, type WebViewNavigation } from "react-native-webview";
import { getAppBaseUrl, isSameAppOrigin } from "../config";
import { requestCurrentGpsCoords } from "../services/gps-location";
import { shareInvoiceNative } from "../services/invoice-share";
import {
  clearSecureSessionMeta,
  saveSecureSessionMeta,
} from "../services/secure-session";
import { BarcodeScannerModal } from "./BarcodeScannerModal";

interface IncomingBridgeMessage {
  type?: string;
  requestId?: string;
  title?: string;
  url?: string;
  text?: string;
  theme?: "light" | "dark";
  tenantSlug?: string;
  userId?: string;
}

function isExternalNativeScheme(url: string): boolean {
  return (
    url.startsWith("tel:") ||
    url.startsWith("mailto:") ||
    url.startsWith("sms:") ||
    url.startsWith("whatsapp:") ||
    url.startsWith("https://wa.me/") ||
    url.startsWith("https://api.whatsapp.com/")
  );
}

function isAllowedExternalUrl(url: string): boolean {
  return (
    url.startsWith("https://") ||
    url.startsWith("http://") ||
    isExternalNativeScheme(url)
  );
}

export function AppWebViewShell(): ReactElement {
  const webRef = useRef<WebView | null>(null);
  const [canGoBack, setCanGoBack] = useState(false);
  const [currentUrl, setCurrentUrl] = useState(getAppBaseUrl());
  const [offline, setOffline] = useState(false);
  const [darkTheme, setDarkTheme] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);

  const showQuickScanFab =
    currentUrl.includes("/company/sales") ||
    currentUrl.includes("/company/pos") ||
    currentUrl.includes("/company/inventory");

  useEffect(() => {
    if (Platform.OS !== "android") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (scannerOpen) {
        setScannerOpen(false);
        return true;
      }
      if (canGoBack && webRef.current) {
        webRef.current.goBack();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [canGoBack, scannerOpen]);

  const handleNavChange = useCallback((nav: WebViewNavigation) => {
    setCanGoBack(nav.canGoBack);
    if (nav.url) setCurrentUrl(nav.url);
  }, []);

  const injectScannedBarcode = useCallback((code: string) => {
    const safeLiteral = JSON.stringify(code);
    const script = `
      if (typeof window.__NEXAPOS_ON_BARCODE__ === "function") {
        window.__NEXAPOS_ON_BARCODE__(${safeLiteral});
      } else {
        window.dispatchEvent(new CustomEvent("nexapos:barcode-scan", { detail: ${safeLiteral} }));
      }
      true;
    `;
    webRef.current?.injectJavaScript(script);
  }, []);

  const injectGpsResult = useCallback(
    (payload: {
      requestId?: string;
      ok: boolean;
      latitude?: number;
      longitude?: number;
      accuracyMeters?: number | null;
      error?: string;
    }) => {
      const safeJson = JSON.stringify(payload);
      const script = `
        if (typeof window.__NEXAPOS_ON_GPS__ === "function") {
          window.__NEXAPOS_ON_GPS__(${safeJson});
        } else {
          window.dispatchEvent(new CustomEvent("nexapos:gps-result", { detail: ${safeJson} }));
        }
        true;
      `;
      webRef.current?.injectJavaScript(script);
    },
    []
  );

  const handleWebMessage = useCallback(
    (event: WebViewMessageEvent) => {
      if (!event.nativeEvent.url || !isSameAppOrigin(event.nativeEvent.url)) {
        return;
      }
      let payload: IncomingBridgeMessage | null = null;
      try {
        payload = JSON.parse(event.nativeEvent.data) as IncomingBridgeMessage;
      } catch {
        return;
      }
      if (!payload?.type) return;

      if (payload.type === "OPEN_BARCODE_SCANNER") {
        setScannerOpen(true);
      } else if (payload.type === "REQUEST_GPS_COORDS") {
        const reqId = payload.requestId;
        void requestCurrentGpsCoords().then((res) =>
          injectGpsResult({ requestId: reqId, ...res })
        );
      } else if (payload.type === "THEME_CHANGE") {
        setDarkTheme(payload.theme === "dark");
      } else if (payload.type === "SHARE_INVOICE" && payload.url) {
        if (!isSameAppOrigin(payload.url)) return;
        void shareInvoiceNative({
          title: payload.title ?? "Invoice",
          url: payload.url,
          text: payload.text,
        });
      } else if (payload.type === "OPEN_EXTERNAL_URL" && payload.url) {
        if (!isAllowedExternalUrl(payload.url)) return;
        void Linking.openURL(payload.url).catch(() => {});
      } else if (payload.type === "SAVE_SESSION_META" && payload.tenantSlug && payload.userId) {
        void saveSecureSessionMeta({
          tenantSlug: payload.tenantSlug,
          userId: payload.userId,
          savedAtIso: new Date().toISOString(),
        });
      } else if (payload.type === "CLEAR_SESSION_META") {
        void clearSecureSessionMeta();
      }
    },
    [injectGpsResult]
  );

  const baseUrl = getAppBaseUrl();

  return (
    <SafeAreaView
      style={[styles.safe, darkTheme ? styles.safeDark : styles.safeLight]}
      edges={["top", "left", "right"]}
    >
      <StatusBar style={darkTheme ? "light" : "dark"} />

      {offline ? (
        <View style={styles.offlineBox}>
          <Text style={styles.offlineTitle}>Connection Offline</Text>
          <Text style={styles.offlineSub}>
            Unable to reach {baseUrl}. Check your Wi-Fi or mobile network and retry.
          </Text>
          <Pressable
            onPress={() => {
              setOffline(false);
              webRef.current?.reload();
            }}
            style={styles.retryBtn}
            accessibilityRole="button"
          >
            <Text style={styles.retryText}>Retry Connection</Text>
          </Pressable>
        </View>
      ) : (
        <WebView
          ref={webRef}
          source={{ uri: baseUrl }}
          style={styles.webview}
          pullToRefreshEnabled
          allowsBackForwardNavigationGestures
          sharedCookiesEnabled
          thirdPartyCookiesEnabled
          domStorageEnabled
          javaScriptEnabled
          onShouldStartLoadWithRequest={(req) => {
            if (isExternalNativeScheme(req.url)) {
              void Linking.openURL(req.url).catch(() => {});
              return false;
            }
            if (!isSameAppOrigin(req.url)) {
              if (req.url.startsWith("https://") || req.url.startsWith("http://")) {
                void Linking.openURL(req.url).catch(() => {});
              }
              return false;
            }
            return true;
          }}
          onNavigationStateChange={handleNavChange}
          onMessage={handleWebMessage}
          onError={() => setOffline(true)}
          onHttpError={(e) => {
            if (e.nativeEvent.statusCode >= 502) setOffline(true);
          }}
        />
      )}

      {showQuickScanFab && !offline && (
        <Pressable
          onPress={() => setScannerOpen(true)}
          style={styles.scanFab}
          accessibilityRole="button"
          accessibilityLabel="Scan product barcode"
        >
          <Text style={styles.scanFabText}>Scan SKU</Text>
        </Pressable>
      )}

      <BarcodeScannerModal
        visible={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScanned={injectScannedBarcode}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  safeLight: { backgroundColor: "#FAFBFD" },
  safeDark: { backgroundColor: "#0F1B33" },
  webview: { flex: 1 },
  offlineBox: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    backgroundColor: "#0F1B33",
    gap: 12,
  },
  offlineTitle: { color: "#F0F6FF", fontSize: 18, fontWeight: "700" },
  offlineSub: { color: "#9CB3D9", fontSize: 13, textAlign: "center" },
  retryBtn: {
    minHeight: 46,
    paddingHorizontal: 20,
    borderRadius: 12,
    backgroundColor: "#2563EB",
    alignItems: "center",
    justifyContent: "center",
  },
  retryText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
  scanFab: {
    position: "absolute",
    right: 16,
    bottom: 84,
    minHeight: 46,
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: "#2563EB",
    alignItems: "center",
    justifyContent: "center",
    elevation: 4,
  },
  scanFabText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
});
