use serde::{Deserialize, Serialize};
use std::fs;
use std::io::Write;
use std::net::{SocketAddr, TcpStream, ToSocketAddrs};
use std::path::Path;
use std::time::Duration;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum PrinterMode {
    #[serde(rename = "LAN_TCP_9100")]
    LanTcp9100,
    #[serde(rename = "OS_SPOOLER")]
    OsSpooler,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ThermalPrinterConfig {
    pub mode: PrinterMode,
    pub host: Option<String>,
    pub port: Option<u16>,
    pub printer_name: Option<String>,
    #[serde(default)]
    pub paper_width_mm: Option<u8>,
    #[serde(default)]
    pub open_cash_drawer: Option<bool>,
}

pub fn load_config_from_disk(path: &Path) -> Option<ThermalPrinterConfig> {
    let raw = fs::read_to_string(path).ok()?;
    serde_json::from_str::<ThermalPrinterConfig>(&raw).ok()
}

pub fn save_config_to_disk(path: &Path, cfg: &ThermalPrinterConfig) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Failed creating config dir: {}", e))?;
    }
    let json = serde_json::to_string_pretty(cfg)
        .map_err(|e| format!("Failed serializing printer config: {}", e))?;
    fs::write(path, json).map_err(|e| format!("Failed saving printer config: {}", e))
}

/// Standard ESC/POS cash drawer kick pulse (`ESC p 0 25 250`).
const CASH_DRAWER_PULSE: [u8; 5] = [0x1B, 0x70, 0x00, 0x19, 0xFA];

/// Encodes 80mm/58mm receipt lines into standard ESC/POS binary bytes:
/// `ESC @` (init), centered title, lines with CRLF, optional cash drawer pulse, feed & cut.
pub fn encode_escpos_bytes(title: &str, lines: &[String], paper_width_mm: u8, kick_drawer: bool) -> Vec<u8> {
    let divider = if paper_width_mm <= 58 {
        "--------------------------------\r\n"
    } else {
        "------------------------------------------------\r\n"
    };
    let mut buf: Vec<u8> = Vec::with_capacity(1024);
    buf.extend_from_slice(&[0x1B, 0x40]); // ESC @ Initialize printer
    if kick_drawer {
        buf.extend_from_slice(&CASH_DRAWER_PULSE);
    }
    buf.extend_from_slice(&[0x1B, 0x61, 0x01]); // Center align header
    buf.extend_from_slice(&[0x1B, 0x45, 0x01]); // Bold on
    buf.extend_from_slice(title.as_bytes());
    buf.extend_from_slice(b"\r\n");
    buf.extend_from_slice(&[0x1B, 0x45, 0x00]); // Bold off
    buf.extend_from_slice(&[0x1B, 0x61, 0x00]); // Left align body
    buf.extend_from_slice(divider.as_bytes());

    for line in lines {
        buf.extend_from_slice(line.as_bytes());
        buf.extend_from_slice(b"\r\n");
    }

    buf.extend_from_slice(b"\r\n\r\n\r\n\r\n");
    buf.extend_from_slice(&[0x1D, 0x56, 0x42, 0x00]); // GS V 66 0 Feed & Cut
    buf
}

const ALLOWED_PRINTER_PORTS: [u16; 5] = [9100, 9101, 9102, 515, 631];

fn send_raw_tcp(host: &str, port: u16, payload: &[u8]) -> Result<(), String> {
    if !ALLOWED_PRINTER_PORTS.contains(&port) {
        return Err(format!(
            "Disallowed thermal printer port {}. Permitted ports: 9100, 9101, 9102, 515, 631.",
            port
        ));
    }
    let addr_str = format!("{}:{}", host.trim(), port);
    let addrs: Vec<SocketAddr> = addr_str
        .to_socket_addrs()
        .map_err(|e| format!("Invalid printer address '{}': {}", addr_str, e))?
        .collect();
    let target = addrs
        .first()
        .ok_or_else(|| format!("Could not resolve printer address '{}'", addr_str))?;

    let mut stream = TcpStream::connect_timeout(target, Duration::from_secs(3))
        .map_err(|e| format!("Unable to connect to thermal printer {}: {}", addr_str, e))?;
    stream
        .set_write_timeout(Some(Duration::from_secs(4)))
        .map_err(|e| e.to_string())?;
    stream
        .write_all(payload)
        .map_err(|e| format!("Failed writing ESC/POS bytes: {}", e))?;
    stream.flush().map_err(|e| e.to_string())?;
    Ok(())
}

pub fn dispatch_escpos_receipt(
    cfg: &ThermalPrinterConfig,
    title: &str,
    lines: &[String],
    _html: Option<&str>,
) -> Result<bool, String> {
    match cfg.mode {
        PrinterMode::LanTcp9100 => {
            let host = match cfg.host.as_deref().map(str::trim) {
                Some(h) if !h.is_empty() => h,
                _ => return Ok(false),
            };
            let port = cfg.port.unwrap_or(9100);
            let width = cfg.paper_width_mm.unwrap_or(80);
            let kick = cfg.open_cash_drawer.unwrap_or(false);
            let bytes = encode_escpos_bytes(title, lines, width, kick);
            send_raw_tcp(host, port, &bytes)?;
            Ok(true)
        }
        PrinterMode::OsSpooler => Ok(false),
    }
}

pub fn print_test_slip(cfg: &ThermalPrinterConfig) -> Result<bool, String> {
    let lines = vec![
        "NexaPOS Desktop Terminal".to_string(),
        "Thermal ESC/POS Connection Test: OK".to_string(),
        format!("Paper Width: {}mm", cfg.paper_width_mm.unwrap_or(80)),
        format!(
            "Cash Drawer Pulse: {}",
            if cfg.open_cash_drawer.unwrap_or(false) { "Enabled" } else { "Disabled" }
        ),
        "Ready for silent counter billing.".to_string(),
    ];
    dispatch_escpos_receipt(cfg, "PRINTER TEST SLIP", &lines, None)
}

pub fn kick_cash_drawer(cfg: &ThermalPrinterConfig) -> Result<bool, String> {
    match cfg.mode {
        PrinterMode::LanTcp9100 => {
            let host = match cfg.host.as_deref().map(str::trim) {
                Some(h) if !h.is_empty() => h,
                _ => return Err("Configure LAN printer host IP first.".to_string()),
            };
            let port = cfg.port.unwrap_or(9100);
            send_raw_tcp(host, port, &CASH_DRAWER_PULSE)?;
            Ok(true)
        }
        PrinterMode::OsSpooler => Err("Cash drawer kick requires LAN TCP :9100 ESC/POS mode.".to_string()),
    }
}

pub fn dispatch_html_spool(
    _cfg: &ThermalPrinterConfig,
    _title: &str,
    _html: &str,
) -> Result<bool, String> {
    Ok(false)
}

pub fn discover_printers() -> Vec<String> {
    #[cfg(target_os = "windows")]
    {
        if let Ok(out) = std::process::Command::new("powershell")
            .args([
                "-NoProfile",
                "-Command",
                "Get-Printer | Select-Object -ExpandProperty Name",
            ])
            .output()
        {
            if out.status.success() {
                return String::from_utf8_lossy(&out.stdout)
                    .lines()
                    .map(|l| l.trim().to_string())
                    .filter(|l| !l.is_empty())
                    .collect();
            }
        }
    }
    Vec::new()
}
