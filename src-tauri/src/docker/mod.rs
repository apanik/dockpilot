pub mod containers;
pub mod exec;
pub mod images;
pub mod logs;
pub mod stats;

use chrono::{DateTime, Local, Utc};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::io::{BufRead, BufReader, Read, Write};
use std::os::unix::net::UnixStream;
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc,
};
use std::thread;
use std::time::Duration;
use tauri::{AppHandle, Manager};
use uuid::Uuid;

const SOCKET_PATH: &str = "/var/run/docker.sock";

fn format_timestamp(epoch: i64) -> String {
    DateTime::<Utc>::from(std::time::UNIX_EPOCH + std::time::Duration::from_secs(epoch as u64))
        .with_timezone(&Local)
        .to_rfc3339()
}

#[derive(Debug, thiserror::Error)]
pub enum DockerError {
    #[error("Docker socket is not accessible: {0}")]
    Socket(String),
    #[error("Docker Engine error: {0}")]
    Engine(String),
    #[error("Docker permission denied. Add your user to the docker group, then sign out and sign back in.")]
    PermissionDenied,
    #[error("Unexpected Docker response: {0}")]
    Unexpected(String),
}

pub type Result<T> = std::result::Result<T, DockerError>;

#[derive(Clone)]
pub struct DockerClient {
    socket_path: String,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct ContainerPort {
    pub private_port: u16,
    pub public_port: Option<u16>,
    #[serde(rename = "type")]
    pub r#type: String,
    pub ip: Option<String>,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct ContainerSummary {
    pub id: String,
    pub name: String,
    pub image: String,
    pub image_id: String,
    pub state: String,
    pub status: String,
    pub created_at: String,
    pub ports: Vec<ContainerPort>,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct ImageSummary {
    pub id: String,
    pub repo_tags: Vec<String>,
    pub repo_digests: Vec<String>,
    pub size: u64,
    pub created_at: String,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct VolumeSummary {
    pub name: String,
    pub driver: String,
    pub mountpoint: String,
    pub scope: Option<String>,
    pub labels: Option<HashMap<String, String>>,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct NetworkSummary {
    pub id: String,
    pub name: String,
    pub driver: String,
    pub scope: String,
    pub internal: bool,
    pub attachable: bool,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct ContainerStats {
    pub id: String,
    pub cpu_percent: f64,
    pub memory_usage: u64,
    pub memory_limit: u64,
    pub memory_percent: f64,
    pub network_rx: u64,
    pub network_tx: u64,
    pub block_read: u64,
    pub block_write: u64,
    pub pids: u64,
    pub timestamp: String,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct HealthPayload {
    pub ok: bool,
    pub docker_version: Option<String>,
    pub api_version: Option<String>,
    pub message: Option<String>,
    pub permission_hint: bool,
}

pub struct LogStreamHandle {
    pub stream_id: String,
    cancelled: Arc<AtomicBool>,
}

impl LogStreamHandle {
    pub fn cancel(&self) {
        self.cancelled.store(true, Ordering::SeqCst);
    }
}

pub struct ExecSessionHandle {
    pub session_id: String,
    cancelled: Arc<AtomicBool>,
    writer: Arc<std::sync::Mutex<UnixStream>>,
}

impl ExecSessionHandle {
    pub fn cancel(&self) {
        self.cancelled.store(true, Ordering::SeqCst);
    }

    pub fn write(&self, data: &[u8]) -> std::io::Result<()> {
        let mut guard = self.writer.lock().unwrap();
        guard.write_all(data)?;
        guard.flush()
    }

    pub fn resize(&self, cols: u16, rows: u16) -> std::io::Result<()> {
        let _ = (cols, rows);
        Ok(())
    }
}

impl DockerClient {
    pub fn new() -> Self {
        Self {
            socket_path: SOCKET_PATH.to_string(),
        }
    }

    fn connect(&self) -> Result<UnixStream> {
        UnixStream::connect(&self.socket_path).map_err(|err| {
            if err.kind() == std::io::ErrorKind::PermissionDenied {
                DockerError::PermissionDenied
            } else {
                DockerError::Socket(err.to_string())
            }
        })
    }

    fn request(
        &self,
        method: &str,
        path: &str,
        body: Option<&str>,
        extra_headers: &[(&str, &str)],
    ) -> Result<(u16, HashMap<String, String>, Vec<u8>)> {
        let mut stream = self.connect()?;
        let body = body.unwrap_or("");
        let mut request = format!(
      "{method} {path} HTTP/1.1\r\nHost: docker\r\nUser-Agent: DockPilot\r\nConnection: close\r\n"
    );
        if !body.is_empty() {
            request.push_str("Content-Type: application/json\r\n");
            request.push_str(&format!("Content-Length: {}\r\n", body.len()));
        }
        for (key, value) in extra_headers {
            request.push_str(&format!("{key}: {value}\r\n"));
        }
        request.push_str("\r\n");
        request.push_str(body);
        stream
            .write_all(request.as_bytes())
            .map_err(|err| DockerError::Socket(err.to_string()))?;

        let mut reader = BufReader::new(stream);
        let mut status_line = String::new();
        reader
            .read_line(&mut status_line)
            .map_err(|err| DockerError::Socket(err.to_string()))?;
        let status = status_line
            .split_whitespace()
            .nth(1)
            .and_then(|s| s.parse::<u16>().ok())
            .ok_or_else(|| DockerError::Unexpected(status_line.clone()))?;

        let mut headers = HashMap::new();
        let mut line = String::new();
        loop {
            line.clear();
            let bytes = reader
                .read_line(&mut line)
                .map_err(|err| DockerError::Socket(err.to_string()))?;
            if bytes == 0 || line == "\r\n" {
                break;
            }
            if let Some((key, value)) = line.split_once(':') {
                headers.insert(key.trim().to_lowercase(), value.trim().to_string());
            }
        }

        let mut body_bytes = Vec::new();
        if let Some(len) = headers
            .get("content-length")
            .and_then(|value| value.parse::<usize>().ok())
        {
            let mut body_buf = vec![0u8; len];
            reader
                .read_exact(&mut body_buf)
                .map_err(|err| DockerError::Socket(err.to_string()))?;
            body_bytes = body_buf;
        } else if headers
            .get("transfer-encoding")
            .map(|value| value.eq_ignore_ascii_case("chunked"))
            .unwrap_or(false)
        {
            loop {
                let mut size_line = String::new();
                reader
                    .read_line(&mut size_line)
                    .map_err(|err| DockerError::Socket(err.to_string()))?;
                let size = usize::from_str_radix(size_line.trim(), 16)
                    .map_err(|_| DockerError::Unexpected(size_line.clone()))?;
                if size == 0 {
                    break;
                }
                let mut chunk = vec![0u8; size];
                reader
                    .read_exact(&mut chunk)
                    .map_err(|err| DockerError::Socket(err.to_string()))?;
                body_bytes.extend_from_slice(&chunk);
                let mut crlf = [0u8; 2];
                reader
                    .read_exact(&mut crlf)
                    .map_err(|err| DockerError::Socket(err.to_string()))?;
            }
        } else {
            reader
                .read_to_end(&mut body_bytes)
                .map_err(|err| DockerError::Socket(err.to_string()))?;
        }
        Ok((status, headers, body_bytes))
    }

    fn stream_request<F>(
        &self,
        method: &str,
        path: &str,
        body: Option<&str>,
        extra_headers: &[(&str, &str)],
        mut callback: F,
    ) -> Result<()>
    where
        F: FnMut(&[u8]) -> bool + Send + 'static,
    {
        let mut stream = self.connect()?;
        stream
            .set_read_timeout(Some(Duration::from_millis(500)))
            .map_err(|err| DockerError::Socket(err.to_string()))?;
        let body = body.unwrap_or("");
        let mut request = format!(
      "{method} {path} HTTP/1.1\r\nHost: docker\r\nUser-Agent: DockPilot\r\nConnection: close\r\n"
    );
        if !body.is_empty() {
            request.push_str("Content-Type: application/json\r\n");
            request.push_str(&format!("Content-Length: {}\r\n", body.len()));
        }
        for (key, value) in extra_headers {
            request.push_str(&format!("{key}: {value}\r\n"));
        }
        request.push_str("\r\n");
        request.push_str(body);
        stream
            .write_all(request.as_bytes())
            .map_err(|err| DockerError::Socket(err.to_string()))?;

        let mut reader = BufReader::new(stream);
        let mut status_line = String::new();
        reader
            .read_line(&mut status_line)
            .map_err(|err| DockerError::Socket(err.to_string()))?;
        let status = status_line
            .split_whitespace()
            .nth(1)
            .and_then(|s| s.parse::<u16>().ok())
            .ok_or_else(|| DockerError::Unexpected(status_line.clone()))?;
        if status >= 400 {
            let mut body_text = String::new();
            let _ = reader.read_to_string(&mut body_text);
            return Err(self.error_from_body(status, body_text));
        }
        let mut headers = HashMap::new();
        let mut line = String::new();
        loop {
            line.clear();
            let bytes = reader
                .read_line(&mut line)
                .map_err(|err| DockerError::Socket(err.to_string()))?;
            if bytes == 0 || line == "\r\n" {
                break;
            }
            if let Some((key, value)) = line.split_once(':') {
                headers.insert(key.trim().to_lowercase(), value.trim().to_string());
            }
        }
        let chunked = headers
            .get("transfer-encoding")
            .map(|value| value.eq_ignore_ascii_case("chunked"))
            .unwrap_or(false);

        if let Some(len) = headers
            .get("content-length")
            .and_then(|value| value.parse::<usize>().ok())
        {
            let mut remaining = len;
            while remaining > 0 {
                let mut buffer = vec![0u8; remaining.min(8192)];
                let read = reader
                    .read(&mut buffer)
                    .map_err(|err| DockerError::Socket(err.to_string()))?;
                if read == 0 {
                    break;
                }
                remaining -= read;
                if !callback(&buffer[..read]) {
                    break;
                }
            }
            return Ok(());
        }

        if chunked {
            loop {
                let mut size_line = String::new();
                if reader.read_line(&mut size_line).is_err() {
                    break;
                }
                let size = usize::from_str_radix(size_line.trim(), 16).unwrap_or(0);
                if size == 0 {
                    break;
                }
                let mut chunk = vec![0u8; size];
                reader
                    .read_exact(&mut chunk)
                    .map_err(|err| DockerError::Socket(err.to_string()))?;
                let _ = callback(&chunk);
                let mut crlf = [0u8; 2];
                let _ = reader.read_exact(&mut crlf);
            }
            return Ok(());
        }

        let mut buf = [0u8; 8192];
        loop {
            match reader.read(&mut buf) {
                Ok(0) => break,
                Ok(read) => {
                    if !callback(&buf[..read]) {
                        break;
                    }
                }
                Err(err)
                    if err.kind() == std::io::ErrorKind::WouldBlock
                        || err.kind() == std::io::ErrorKind::TimedOut =>
                {
                    continue;
                }
                Err(err) => return Err(DockerError::Socket(err.to_string())),
            }
        }
        Ok(())
    }

    fn error_from_body(&self, status: u16, body: String) -> DockerError {
        let message = if body.is_empty() {
            format!("HTTP {status}")
        } else {
            body
        };
        if status == 401 || status == 403 || message.to_lowercase().contains("permission denied") {
            DockerError::PermissionDenied
        } else {
            DockerError::Engine(message)
        }
    }

    pub fn health(&self) -> Result<HealthPayload> {
        match self.request("GET", "/version", None, &[]) {
            Ok((status, _, body)) if status < 400 => {
                let value: Value = serde_json::from_slice(&body)
                    .map_err(|err| DockerError::Unexpected(err.to_string()))?;
                Ok(HealthPayload {
                    ok: true,
                    docker_version: value
                        .get("Version")
                        .and_then(Value::as_str)
                        .map(str::to_string),
                    api_version: value
                        .get("ApiVersion")
                        .and_then(Value::as_str)
                        .map(str::to_string),
                    message: None,
                    permission_hint: false,
                })
            }
            Ok((status, _, body)) => {
                let body_text = String::from_utf8_lossy(&body).to_string();
                Err(self.error_from_body(status, body_text))
            }
            Err(DockerError::PermissionDenied) => Ok(HealthPayload {
                ok: false,
                docker_version: None,
                api_version: None,
                message: Some("Permission denied on /var/run/docker.sock".into()),
                permission_hint: true,
            }),
            Err(err) => Ok(HealthPayload {
                ok: false,
                docker_version: None,
                api_version: None,
                message: Some(err.to_string()),
                permission_hint: false,
            }),
        }
    }

    pub fn list_containers(&self) -> Result<Vec<ContainerSummary>> {
        let (_, _, body) = self.request("GET", "/containers/json?all=1", None, &[])?;
        let values: Vec<Value> = serde_json::from_slice(&body)
            .map_err(|err| DockerError::Unexpected(err.to_string()))?;
        Ok(values
            .into_iter()
            .map(|value| ContainerSummary {
                id: value
                    .get("Id")
                    .and_then(Value::as_str)
                    .unwrap_or_default()
                    .to_string(),
                name: value
                    .get("Names")
                    .and_then(Value::as_array)
                    .and_then(|names| names.first())
                    .and_then(Value::as_str)
                    .unwrap_or("/")
                    .trim_start_matches('/')
                    .to_string(),
                image: value
                    .get("Image")
                    .and_then(Value::as_str)
                    .unwrap_or_default()
                    .to_string(),
                image_id: value
                    .get("ImageID")
                    .and_then(Value::as_str)
                    .unwrap_or_default()
                    .to_string(),
                state: value
                    .get("State")
                    .and_then(Value::as_str)
                    .unwrap_or_default()
                    .to_string(),
                status: value
                    .get("Status")
                    .and_then(Value::as_str)
                    .unwrap_or_default()
                    .to_string(),
                created_at: value
                    .get("Created")
                    .and_then(Value::as_i64)
                    .map(format_timestamp)
                    .unwrap_or_default(),
                ports: value
                    .get("Ports")
                    .and_then(Value::as_array)
                    .map(|ports| {
                        ports
                            .iter()
                            .map(|port| ContainerPort {
                                private_port: port
                                    .get("PrivatePort")
                                    .and_then(Value::as_u64)
                                    .unwrap_or_default()
                                    as u16,
                                public_port: port
                                    .get("PublicPort")
                                    .and_then(Value::as_u64)
                                    .map(|value| value as u16),
                                r#type: port
                                    .get("Type")
                                    .and_then(Value::as_str)
                                    .unwrap_or_default()
                                    .to_string(),
                                ip: port.get("IP").and_then(Value::as_str).map(str::to_string),
                            })
                            .collect()
                    })
                    .unwrap_or_default(),
            })
            .collect())
    }

    pub fn list_images(&self) -> Result<Vec<ImageSummary>> {
        let (_, _, body) = self.request("GET", "/images/json", None, &[])?;
        let values: Vec<Value> = serde_json::from_slice(&body)
            .map_err(|err| DockerError::Unexpected(err.to_string()))?;
        Ok(values
            .into_iter()
            .map(|value| ImageSummary {
                id: value
                    .get("Id")
                    .and_then(Value::as_str)
                    .unwrap_or_default()
                    .to_string(),
                repo_tags: value
                    .get("RepoTags")
                    .and_then(Value::as_array)
                    .map(|entries| {
                        entries
                            .iter()
                            .filter_map(Value::as_str)
                            .map(str::to_string)
                            .collect()
                    })
                    .unwrap_or_default(),
                repo_digests: value
                    .get("RepoDigests")
                    .and_then(Value::as_array)
                    .map(|entries| {
                        entries
                            .iter()
                            .filter_map(Value::as_str)
                            .map(str::to_string)
                            .collect()
                    })
                    .unwrap_or_default(),
                size: value
                    .get("Size")
                    .and_then(Value::as_u64)
                    .unwrap_or_default(),
                created_at: value
                    .get("Created")
                    .and_then(Value::as_i64)
                    .map(format_timestamp)
                    .unwrap_or_default(),
            })
            .collect())
    }

    pub fn list_volumes(&self) -> Result<Vec<VolumeSummary>> {
        let (_, _, body) = self.request("GET", "/volumes", None, &[])?;
        let value: Value = serde_json::from_slice(&body)
            .map_err(|err| DockerError::Unexpected(err.to_string()))?;
        Ok(value
            .get("Volumes")
            .and_then(Value::as_array)
            .map(|volumes| {
                volumes
                    .iter()
                    .map(|volume| VolumeSummary {
                        name: volume
                            .get("Name")
                            .and_then(Value::as_str)
                            .unwrap_or_default()
                            .to_string(),
                        driver: volume
                            .get("Driver")
                            .and_then(Value::as_str)
                            .unwrap_or_default()
                            .to_string(),
                        mountpoint: volume
                            .get("Mountpoint")
                            .and_then(Value::as_str)
                            .unwrap_or_default()
                            .to_string(),
                        scope: volume
                            .get("Scope")
                            .and_then(Value::as_str)
                            .map(str::to_string),
                        labels: volume.get("Labels").and_then(Value::as_object).map(|map| {
                            map.iter()
                                .map(|(key, value)| {
                                    (key.clone(), value.as_str().unwrap_or_default().to_string())
                                })
                                .collect()
                        }),
                    })
                    .collect()
            })
            .unwrap_or_default())
    }

    pub fn list_networks(&self) -> Result<Vec<NetworkSummary>> {
        let (_, _, body) = self.request("GET", "/networks", None, &[])?;
        let values: Vec<Value> = serde_json::from_slice(&body)
            .map_err(|err| DockerError::Unexpected(err.to_string()))?;
        Ok(values
            .into_iter()
            .map(|value| NetworkSummary {
                id: value
                    .get("Id")
                    .and_then(Value::as_str)
                    .unwrap_or_default()
                    .to_string(),
                name: value
                    .get("Name")
                    .and_then(Value::as_str)
                    .unwrap_or_default()
                    .to_string(),
                driver: value
                    .get("Driver")
                    .and_then(Value::as_str)
                    .unwrap_or_default()
                    .to_string(),
                scope: value
                    .get("Scope")
                    .and_then(Value::as_str)
                    .unwrap_or_default()
                    .to_string(),
                internal: value
                    .get("Internal")
                    .and_then(Value::as_bool)
                    .unwrap_or(false),
                attachable: value
                    .get("Attachable")
                    .and_then(Value::as_bool)
                    .unwrap_or(false),
            })
            .collect())
    }

    pub fn inspect_container(&self, id: &str) -> Result<Value> {
        let (_, _, body) = self.request("GET", &format!("/containers/{id}/json"), None, &[])?;
        serde_json::from_slice(&body).map_err(|err| DockerError::Unexpected(err.to_string()))
    }

    pub fn inspect_volume(&self, name: &str) -> Result<Value> {
        let (_, _, body) = self.request("GET", &format!("/volumes/{name}"), None, &[])?;
        serde_json::from_slice(&body).map_err(|err| DockerError::Unexpected(err.to_string()))
    }

    pub fn inspect_network(&self, id: &str) -> Result<Value> {
        let (_, _, body) = self.request("GET", &format!("/networks/{id}"), None, &[])?;
        serde_json::from_slice(&body).map_err(|err| DockerError::Unexpected(err.to_string()))
    }

    pub fn start_container(&self, id: &str) -> Result<()> {
        let (status, _, body) =
            self.request("POST", &format!("/containers/{id}/start"), Some("{}"), &[])?;
        if status >= 400 {
            return Err(self.error_from_body(status, String::from_utf8_lossy(&body).to_string()));
        }
        Ok(())
    }

    pub fn stop_container(&self, id: &str) -> Result<()> {
        let (status, _, body) =
            self.request("POST", &format!("/containers/{id}/stop"), Some("{}"), &[])?;
        if status >= 400 {
            return Err(self.error_from_body(status, String::from_utf8_lossy(&body).to_string()));
        }
        Ok(())
    }

    pub fn restart_container(&self, id: &str) -> Result<()> {
        let (status, _, body) = self.request(
            "POST",
            &format!("/containers/{id}/restart"),
            Some("{}"),
            &[],
        )?;
        if status >= 400 {
            return Err(self.error_from_body(status, String::from_utf8_lossy(&body).to_string()));
        }
        Ok(())
    }

    pub fn remove_container(&self, id: &str) -> Result<()> {
        let (status, _, body) = self.request(
            "DELETE",
            &format!("/containers/{id}?force=true&v=false"),
            None,
            &[],
        )?;
        if status >= 400 {
            return Err(self.error_from_body(status, String::from_utf8_lossy(&body).to_string()));
        }
        Ok(())
    }

    pub fn pull_image(&self, name: &str) -> Result<()> {
        let (status, _, body) = self.request(
            "POST",
            &format!("/images/create?fromImage={name}"),
            None,
            &[],
        )?;
        if status >= 400 {
            return Err(self.error_from_body(status, String::from_utf8_lossy(&body).to_string()));
        }
        Ok(())
    }

    pub fn remove_image(&self, id: &str) -> Result<()> {
        let (status, _, body) =
            self.request("DELETE", &format!("/images/{id}?force=true"), None, &[])?;
        if status >= 400 {
            return Err(self.error_from_body(status, String::from_utf8_lossy(&body).to_string()));
        }
        Ok(())
    }

    pub fn remove_volume(&self, name: &str) -> Result<()> {
        let (status, _, body) = self.request("DELETE", &format!("/volumes/{name}"), None, &[])?;
        if status >= 400 {
            return Err(self.error_from_body(status, String::from_utf8_lossy(&body).to_string()));
        }
        Ok(())
    }

    pub fn remove_network(&self, id: &str) -> Result<()> {
        let (status, _, body) = self.request("DELETE", &format!("/networks/{id}"), None, &[])?;
        if status >= 400 {
            return Err(self.error_from_body(status, String::from_utf8_lossy(&body).to_string()));
        }
        Ok(())
    }

    pub fn container_stats(&self, id: &str) -> Result<ContainerStats> {
        let (_, _, body) = self.request(
            "GET",
            &format!("/containers/{id}/stats?stream=false"),
            None,
            &[],
        )?;
        let value: Value = serde_json::from_slice(&body)
            .map_err(|err| DockerError::Unexpected(err.to_string()))?;
        let cpu_delta = value["cpu_stats"]["cpu_usage"]["total_usage"]
            .as_f64()
            .unwrap_or(0.0)
            - value["precpu_stats"]["cpu_usage"]["total_usage"]
                .as_f64()
                .unwrap_or(0.0);
        let system_delta = value["cpu_stats"]["system_cpu_usage"]
            .as_f64()
            .unwrap_or(0.0)
            - value["precpu_stats"]["system_cpu_usage"]
                .as_f64()
                .unwrap_or(0.0);
        let online_cpus = value["cpu_stats"]["online_cpus"]
            .as_f64()
            .unwrap_or(1.0)
            .max(1.0);
        let cpu_percent = if system_delta > 0.0 {
            (cpu_delta / system_delta) * online_cpus * 100.0
        } else {
            0.0
        };
        let memory_usage = value["memory_stats"]["usage"].as_u64().unwrap_or(0);
        let memory_limit = value["memory_stats"]["limit"].as_u64().unwrap_or(0);
        let memory_percent = if memory_limit > 0 {
            (memory_usage as f64 / memory_limit as f64) * 100.0
        } else {
            0.0
        };
        let network_rx = value["networks"]
            .as_object()
            .map(|map| {
                map.values()
                    .map(|entry| entry["rx_bytes"].as_u64().unwrap_or(0))
                    .sum()
            })
            .unwrap_or(0);
        let network_tx = value["networks"]
            .as_object()
            .map(|map| {
                map.values()
                    .map(|entry| entry["tx_bytes"].as_u64().unwrap_or(0))
                    .sum()
            })
            .unwrap_or(0);
        let block_read = value["blkio_stats"]["io_service_bytes_recursive"]
            .as_array()
            .map(|entries| {
                entries
                    .iter()
                    .filter(|entry| entry["op"].as_str() == Some("Read"))
                    .map(|entry| entry["value"].as_u64().unwrap_or(0))
                    .sum()
            })
            .unwrap_or(0);
        let block_write = value["blkio_stats"]["io_service_bytes_recursive"]
            .as_array()
            .map(|entries| {
                entries
                    .iter()
                    .filter(|entry| entry["op"].as_str() == Some("Write"))
                    .map(|entry| entry["value"].as_u64().unwrap_or(0))
                    .sum()
            })
            .unwrap_or(0);
        let pids = value["pids_stats"]["current"].as_u64().unwrap_or(0);

        Ok(ContainerStats {
            id: id.to_string(),
            cpu_percent,
            memory_usage,
            memory_limit,
            memory_percent,
            network_rx,
            network_tx,
            block_read,
            block_write,
            pids,
            timestamp: chrono::Utc::now().to_rfc3339(),
        })
    }

    pub fn start_logs_stream(&self, app: AppHandle, container_id: &str) -> Result<LogStreamHandle> {
        let stream_id = format!("{container_id}-{}", Uuid::new_v4());
        let cancelled = Arc::new(AtomicBool::new(false));
        let cancel_clone = cancelled.clone();
        let app_handle = app.clone();
        let container = container_id.to_string();
        let event_stream_id = stream_id.clone();
        thread::spawn(move || {
            let path = format!(
                "/containers/{container}/logs?follow=1&stdout=1&stderr=1&timestamps=1&tail=200"
            );
            let client = DockerClient::new();
            let result = client.stream_request("GET", &path, None, &[], move |bytes| {
                if cancel_clone.load(Ordering::SeqCst) {
                    return false;
                }
                if bytes.is_empty() {
                    return true;
                }
                let text = String::from_utf8_lossy(bytes).to_string();
                let _ = app_handle.emit_all(
                    &format!("dockpilot://logs/{event_stream_id}"),
                    LogEvent { data: text },
                );
                true
            });
            let _ = result;
        });
        Ok(LogStreamHandle {
            stream_id,
            cancelled,
        })
    }

    pub fn open_exec_session(
        &self,
        app: AppHandle,
        container_id: &str,
    ) -> Result<ExecSessionHandle> {
        let payload = json!({
          "AttachStdin": true,
          "AttachStdout": true,
          "AttachStderr": true,
          "Tty": true,
          "Cmd": ["/bin/sh"]
        });
        let (_, _, body) = self.request(
            "POST",
            &format!("/containers/{container_id}/exec"),
            Some(&payload.to_string()),
            &[],
        )?;
        let value: Value = serde_json::from_slice(&body)
            .map_err(|err| DockerError::Unexpected(err.to_string()))?;
        let exec_id = value
            .get("Id")
            .and_then(Value::as_str)
            .ok_or_else(|| DockerError::Unexpected("missing exec id".into()))?;
        let mut stream = self.connect()?;
        let start_payload = json!({ "Detach": false, "Tty": true });
        let mut request = format!(
      "POST /exec/{exec_id}/start HTTP/1.1\r\nHost: docker\r\nUser-Agent: DockPilot\r\nConnection: Upgrade\r\nUpgrade: tcp\r\nContent-Type: application/json\r\nContent-Length: {}\r\n\r\n{}",
      start_payload.to_string().len(),
      start_payload
    );
        stream
            .write_all(request.as_bytes())
            .map_err(|err| DockerError::Socket(err.to_string()))?;
        let mut reader = BufReader::new(stream);
        let mut status_line = String::new();
        reader
            .read_line(&mut status_line)
            .map_err(|err| DockerError::Socket(err.to_string()))?;
        let status = status_line
            .split_whitespace()
            .nth(1)
            .and_then(|s| s.parse::<u16>().ok())
            .ok_or_else(|| DockerError::Unexpected(status_line.clone()))?;
        if status >= 400 {
            let mut body_text = String::new();
            let _ = reader.read_to_string(&mut body_text);
            return Err(self.error_from_body(status, body_text));
        }
        let mut line = String::new();
        loop {
            line.clear();
            let bytes = reader
                .read_line(&mut line)
                .map_err(|err| DockerError::Socket(err.to_string()))?;
            if bytes == 0 || line == "\r\n" {
                break;
            }
        }
        let mut stream = reader.into_inner();
        let _ = stream.set_read_timeout(Some(Duration::from_millis(500)));
        let writer = stream
            .try_clone()
            .map_err(|err| DockerError::Socket(err.to_string()))?;
        let reader_stream = stream;
        let session_id = Uuid::new_v4().to_string();
        let cancelled = Arc::new(AtomicBool::new(false));
        let cancel_clone = cancelled.clone();
        let app_handle = app.clone();
        let event_name = format!("dockpilot://exec/{session_id}");
        let session_id_for_thread = session_id.clone();
        thread::spawn(move || {
            let mut reader = reader_stream;
            let mut buffer = [0u8; 4096];
            while !cancel_clone.load(Ordering::SeqCst) {
                match reader.read(&mut buffer) {
                    Ok(0) => break,
                    Ok(read) => {
                        let text = String::from_utf8_lossy(&buffer[..read]).to_string();
                        let _ = app_handle.emit_all(&event_name, TerminalEvent { data: text });
                    }
                    Err(err)
                        if err.kind() == std::io::ErrorKind::WouldBlock
                            || err.kind() == std::io::ErrorKind::TimedOut =>
                    {
                        continue
                    }
                    Err(_) => break,
                }
            }
        });
        Ok(ExecSessionHandle {
            session_id: session_id_for_thread,
            cancelled,
            writer: Arc::new(std::sync::Mutex::new(writer)),
        })
    }

    pub fn prune(&self, kind: &str) -> Result<String> {
        let path = match kind {
            "containers" => "/containers/prune",
            "images" => "/images/prune",
            "volumes" => "/volumes/prune",
            "networks" => "/networks/prune",
            "all" => "/system/prune?volumes=true",
            _ => {
                return Err(DockerError::Unexpected(format!(
                    "Unknown prune kind: {kind}"
                )))
            }
        };
        let (status, _, body) = self.request("POST", path, Some("{}"), &[])?;
        if status >= 400 {
            return Err(self.error_from_body(status, String::from_utf8_lossy(&body).to_string()));
        }
        Ok(String::from_utf8_lossy(&body).to_string())
    }
}

#[derive(Serialize, Deserialize, Clone)]
pub struct LogEvent {
    pub data: String,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct TerminalEvent {
    pub data: String,
}
