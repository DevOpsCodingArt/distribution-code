# NexaPOS Mobile Super-App (`apps/mobile` — React Native Expo)

Native Hermes-powered mobile shell wrapping the responsive Next.js 16 platform (`pos/`) with:
- Safe-area status-bar theming & Android hardware back-button history support
- Pull-to-refresh & offline auto-retry screen
- `expo-secure-store` session metadata persistence
- Native `expo-camera` EAN-13 / EAN-8 / UPC / Code128 / QR barcode scanner injecting scanned SKUs directly into `/company/sales` (POS) and `/company/inventory` search inputs via `window.__NEXAPOS_ON_BARCODE__`
- Native invoice PDF / receipt share handoff via `expo-file-system` + `expo-sharing`.

## Run with Expo Go QR Code (Zero Android Studio Install)
```bash
cd apps/mobile
npm install
npm run typecheck

# Point to your LAN PC or deployed HTTPS origin
EXPO_PUBLIC_APP_URL="http://192.168.1.10:3000" npx expo start
```

Scan the QR code in the Expo Go app on Android or iOS.

## Cloud `.apk` / `.aab` Build (EAS)
```bash
npx eas-cli build --platform android --profile preview
```
