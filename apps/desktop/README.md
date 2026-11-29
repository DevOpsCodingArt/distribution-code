# NexaPOS Desktop Terminal (`apps/desktop` — Tauri v2)

Native ~8MB desktop wrapper around the Next.js 16 POS & Distribution web platform (`pos/`) with:
- Auto-reconnect offline landing screen probing `/api/health`
- `F1–F10` POS keyboard shortcut pass-through
- Silent 80mm ESC/POS LAN (`:9100`) thermal receipt printing bridge (`print_escpos_receipt`) with automatic fallback to browser/OS spooler print.

## Prerequisites (Native Binary Build)
- Node.js 20+
- Rust toolchain (`https://rustup.rs`) + Visual Studio C++ Build Tools (Windows)

## Development & Build
```bash
cd apps/desktop
npm install
npm run typecheck

# Launch desktop shell pointing at local or production Next.js URL
NEXAPOS_WEB_URL="http://localhost:3000" npm run dev

# Configure optional silent LAN 80mm ESC/POS thermal printer
NEXAPOS_PRINTER_HOST="192.168.1.200" NEXAPOS_PRINTER_PORT="9100" npm run dev

# Build signed Windows .exe / .msi installer
npm run build
```
