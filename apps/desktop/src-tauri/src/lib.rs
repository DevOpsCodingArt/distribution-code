mod printer;

use std::sync::Mutex;
use tauri::Manager;

pub struct DesktopAppState {
    pub web_origin: String,
    pub printer_config: Mutex<printer::ThermalPrinterConfig>,
}

#[tauri::command]
fn get_web_origin(state: tauri::State<'_, DesktopAppState>) -> String {
    state.web_origin.clone()
}

#[tauri::command]
fn configure_thermal_printer(
    state: tauri::State<'_, DesktopAppState>,
    config: printer::ThermalPrinterConfig,
) -> Result<bool, String> {
    let mut guard = state
        .printer_config
        .lock()
        .map_err(|_| "Printer state lock poisoned".to_string())?;
    *guard = config;
    Ok(true)
}

#[tauri::command]
fn list_printers() -> Vec<String> {
    printer::discover_printers()
}

#[tauri::command]
fn print_escpos_receipt(
    state: tauri::State<'_, DesktopAppState>,
    title: String,
    text_lines: Vec<String>,
    html: Option<String>,
) -> Result<bool, String> {
    let cfg = state
        .printer_config
        .lock()
        .map_err(|_| "Printer state lock poisoned".to_string())?
        .clone();
    printer::dispatch_escpos_receipt(&cfg, &title, &text_lines, html.as_deref())
}

#[tauri::command]
fn print_receipt_html(
    state: tauri::State<'_, DesktopAppState>,
    title: String,
    html: String,
) -> Result<bool, String> {
    let cfg = state
        .printer_config
        .lock()
        .map_err(|_| "Printer state lock poisoned".to_string())?
        .clone();
    printer::dispatch_html_spool(&cfg, &title, &html)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let web_origin = std::env::var("NEXAPOS_WEB_URL")
        .unwrap_or_else(|_| "http://192.168.1.7:3000".to_string());

    let default_printer = printer::ThermalPrinterConfig {
        mode: std::env::var("NEXAPOS_PRINTER_HOST")
            .ok()
            .filter(|v| !v.trim().is_empty())
            .map(|_| printer::PrinterMode::LanTcp9100)
            .unwrap_or(printer::PrinterMode::OsSpooler),
        host: std::env::var("NEXAPOS_PRINTER_HOST").ok(),
        port: std::env::var("NEXAPOS_PRINTER_PORT")
            .ok()
            .and_then(|v| v.parse::<u16>().ok())
            .or(Some(9100)),
        printer_name: std::env::var("NEXAPOS_PRINTER_NAME").ok(),
    };

    tauri::Builder::default()
        .manage(DesktopAppState {
            web_origin,
            printer_config: Mutex::new(default_printer),
        })
        .setup(|app| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.set_title("NexaPOS — Enterprise Distribution & Hybrid POS");
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_web_origin,
            configure_thermal_printer,
            list_printers,
            print_escpos_receipt,
            print_receipt_html
        ])
        .run(tauri::generate_context!())
        .expect("error while running NexaPOS Desktop Terminal");
}
