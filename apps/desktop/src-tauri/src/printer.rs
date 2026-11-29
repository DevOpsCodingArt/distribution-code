use serde::{Deserialize, Serialize};
use std::io::Write;
use std::net::{SocketAddr, TcpStream, ToSocketAddrs};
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
}

/// Encodes 80mm receipt lines into standard ESC/POS binary bytes:
/// `ESC @` (init), lines with CRLF, 4 line feeds, and `GS V 66 0` (partial/full cut).
pub fn encode_escpos_bytes(title: &str, lines: &[String]) -> Vec<u8> {
    let mut buf: Vec<u8> = Vec::with_capacity(1024);
    buf.extend_from_slice(&[0x1B, 0x40]); // ESC @ Initialize printer
    buf.extend_from_slice(&[0x1B, 0x61, 0x01]); // Center align header
    buf.extend_from_slice(&[0x1B, 0x45, 0x01]); // Bold on
    buf.extend_from_slice(title.as_bytes());
    buf.extend_from_slice(b"\r\n");
    buf.extend_from_slice(&[0x1B, 0x45, 0x00]); // Bold off
    buf.extend_from_slice(&[0x1B, 0x61, 0x00]); // Left align body
    buf.extend_from_slice(b"------------------------------------------------\r\n");

    for line in lines {
        buf.extend_from_slice(line.as_bytes());
        buf.extend_from_slice(b"\r\n");
    }

    buf.extend_from_slice(b"\r\n\r\n\r\n\r\n");
    buf.extend_from_slice(&[0x1D, 0x56, 0x42, 0x00]); // GS V 66 0 Feed & Cut
    buf
}

fn send_raw_tcp(host: &str, port: u16, payload: &[u8]) -> Result<(), String> {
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
                _ => return Ok(false), // Fallback cleanly to web iframe print
            };
            let port = cfg.port.unwrap_or(9100);
            let bytes = encode_escpos_bytes(title, lines);
            send_raw_tcp(host, port, &bytes)?;
            Ok(true)
        }
        PrinterMode::OsSpooler => {
            // Return false when no LAN raw printer is configured so web print dialog handles OS spooler
            Ok(false)
        }
    }
}

pub fn dispatch_html_spool(
    _cfg: &ThermalPrinterConfig,
    _title: &str,
    _html: &str,
) -> Result<bool, String> {
    // Allow web iframe print preview/spooler for A4 invoices unless a raw ESC/POS printer is active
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
