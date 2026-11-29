import { CameraView, useCameraPermissions, type BarcodeScanningResult } from "expo-camera";
import React, { useState, type ReactElement } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";

interface BarcodeScannerModalProps {
  visible: boolean;
  onClose: () => void;
  onScanned: (code: string) => void;
}

export function BarcodeScannerModal({
  visible,
  onClose,
  onScanned,
}: BarcodeScannerModalProps): ReactElement {
  const [permission, requestPermission] = useCameraPermissions();
  const [locked, setLocked] = useState(false);

  function handleBarcode(result: BarcodeScanningResult): void {
    if (locked) return;
    const code = result.data?.trim();
    if (!code) return;
    setLocked(true);
    onScanned(code);
    onClose();
    setTimeout(() => setLocked(false), 600);
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.root}>
        <View style={styles.header}>
          <Text style={styles.title}>Scan Product Barcode / QR</Text>
          <Pressable onPress={onClose} style={styles.closeBtn} accessibilityRole="button">
            <Text style={styles.closeText}>Close</Text>
          </Pressable>
        </View>

        {!permission?.granted ? (
          <View style={styles.center}>
            <Text style={styles.infoText}>
              Camera permission is required to scan EAN/UPC/SKU barcodes into POS &amp; Inventory.
            </Text>
            <Pressable
              onPress={() => void requestPermission()}
              style={styles.grantBtn}
              accessibilityRole="button"
            >
              <Text style={styles.grantText}>Grant Camera Access</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.cameraWrap}>
            <CameraView
              style={StyleSheet.absoluteFillObject}
              facing="back"
              barcodeScannerSettings={{
                barcodeTypes: ["ean13", "ean8", "upc_a", "upc_e", "code128", "code39", "qr"],
              }}
              onBarcodeScanned={handleBarcode}
            />
            <View style={styles.reticle} />
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#0F1B33" },
  header: {
    paddingTop: 52,
    paddingHorizontal: 16,
    paddingBottom: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: "#243B6B",
  },
  title: { color: "#F0F6FF", fontSize: 16, fontWeight: "700" },
  closeBtn: {
    minHeight: 44,
    minWidth: 64,
    borderRadius: 10,
    backgroundColor: "#1D315B",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  closeText: { color: "#F0F6FF", fontSize: 13, fontWeight: "600" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 16 },
  infoText: { color: "#9CB3D9", textAlign: "center", fontSize: 14, lineHeight: 20 },
  grantBtn: {
    minHeight: 48,
    paddingHorizontal: 20,
    borderRadius: 12,
    backgroundColor: "#2563EB",
    alignItems: "center",
    justifyContent: "center",
  },
  grantText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
  cameraWrap: { flex: 1, alignItems: "center", justifyContent: "center" },
  reticle: {
    width: 260,
    height: 150,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: "#38BDF8",
    backgroundColor: "transparent",
  },
});
