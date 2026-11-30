mod printer;

use std::path::PathBuf;
use std::sync::Mutex;
use tauri::Manager;

pub struct DesktopAppState {
    pub web_origin: String,
    pub config_path: Option<PathBuf>,
    pub printer_config: Mutex<printer::ThermalPrinterConfig>,
}

#[tauri::command]
fn get_web_origin(state: tauri::State<'_, DesktopAppState>) -> String {
    state.web_origin.clone()
}

#[tauri::command]
fn get_thermal_printer_config(
    state: tauri::State<'_, DesktopAppState>,
) -> Result<printer::ThermalPrinterConfig, String> {
    let guard = state
        .printer_config
        .lock()
        .map_err(|_| "Printer state lock poisoned".to_string())?;
    Ok(guard.clone())
}

#[tauri::command]
fn configure_thermal_printer(
    state: tauri::State<'_, DesktopAppState>,
    config: printer::ThermalPrinterConfig,
) -> Result<bool, String> {
    if let Some(ref path) = state.config_path {
        printer::save_config_to_disk(path, &config)?;
    }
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
fn test_thermal_printer(state: tauri::State<'_, DesktopAppState>) -> Result<bool, String> {
    let cfg = state
        .printer_config
        .lock()
        .map_err(|_| "Printer state lock poisoned".to_string())?
        .clone();
    printer::print_test_slip(&cfg)
}

#[tauri::command]
fn open_cash_drawer(state: tauri::State<'_, DesktopAppState>) -> Result<bool, String> {
    let cfg = state
        .printer_config
        .lock()
        .map_err(|_| "Printer state lock poisoned".to_string())?
        .clone();
    printer::kick_cash_drawer(&cfg)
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

    let env_default_printer = printer::ThermalPrinterConfig {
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
        paper_width_mm: Some(80),
        open_cash_drawer: Some(false),
    };

    tauri::Builder::default()
        .setup(move |app| {
            let config_path = app
                .path()
                .app_data_dir()
                .ok()
                .map(|dir| dir.join("printer-config.json"));

            let loaded = config_path
                .as_deref()
                .and_then(printer::load_config_from_disk)
                .unwrap_or(env_default_printer);

            app.manage(DesktopAppState {
                web_origin,
                config_path,
                printer_config: Mutex::new(loaded),
            });

            if let Some(window) = app.get_webview_window("main") {
                let _ = window.set_title("NexaPOS — Enterprise Distribution & Hybrid POS");
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_web_origin,
            get_thermal_printer_config,
            configure_thermal_printer,
            list_printers,
            test_thermal_printer,
            open_cash_drawer,
            print_escpos_receipt,
            print_receipt_html
        ])
        .run(tauri::generate_context!())
        .expect("error while running NexaPOS Desktop Terminal");
}
