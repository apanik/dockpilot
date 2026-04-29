#![cfg_attr(
    all(not(debug_assertions), target_os = "windows"),
    windows_subsystem = "windows"
)]

mod docker;

use crate::docker::*;
use std::sync::Mutex;
use tauri::Manager;

struct AppState {
    client: DockerClient,
    log_streams: Mutex<std::collections::HashMap<String, LogStreamHandle>>,
    exec_sessions: Mutex<std::collections::HashMap<String, ExecSessionHandle>>,
}

#[tauri::command]
fn docker_health(state: tauri::State<AppState>) -> std::result::Result<HealthPayload, String> {
    state.client.health().map_err(|err| err.to_string())
}

#[tauri::command]
fn list_containers(
    state: tauri::State<AppState>,
) -> std::result::Result<Vec<ContainerSummary>, String> {
    state
        .client
        .list_containers()
        .map_err(|err| err.to_string())
}

#[tauri::command]
fn list_images(state: tauri::State<AppState>) -> std::result::Result<Vec<ImageSummary>, String> {
    state.client.list_images().map_err(|err| err.to_string())
}

#[tauri::command]
fn list_volumes(state: tauri::State<AppState>) -> std::result::Result<Vec<VolumeSummary>, String> {
    state.client.list_volumes().map_err(|err| err.to_string())
}

#[tauri::command]
fn list_networks(
    state: tauri::State<AppState>,
) -> std::result::Result<Vec<NetworkSummary>, String> {
    state.client.list_networks().map_err(|err| err.to_string())
}

#[tauri::command]
fn inspect_container(
    state: tauri::State<AppState>,
    id: String,
) -> std::result::Result<serde_json::Value, String> {
    state
        .client
        .inspect_container(&id)
        .map_err(|err| err.to_string())
}

#[tauri::command]
fn inspect_volume(
    state: tauri::State<AppState>,
    name: String,
) -> std::result::Result<serde_json::Value, String> {
    state
        .client
        .inspect_volume(&name)
        .map_err(|err| err.to_string())
}

#[tauri::command]
fn inspect_network(
    state: tauri::State<AppState>,
    id: String,
) -> std::result::Result<serde_json::Value, String> {
    state
        .client
        .inspect_network(&id)
        .map_err(|err| err.to_string())
}

#[tauri::command]
fn start_container(state: tauri::State<AppState>, id: String) -> std::result::Result<(), String> {
    state
        .client
        .start_container(&id)
        .map_err(|err| err.to_string())
}

#[tauri::command]
fn stop_container(state: tauri::State<AppState>, id: String) -> std::result::Result<(), String> {
    state
        .client
        .stop_container(&id)
        .map_err(|err| err.to_string())
}

#[tauri::command]
fn restart_container(state: tauri::State<AppState>, id: String) -> std::result::Result<(), String> {
    state
        .client
        .restart_container(&id)
        .map_err(|err| err.to_string())
}

#[tauri::command]
fn remove_container(state: tauri::State<AppState>, id: String) -> std::result::Result<(), String> {
    state
        .client
        .remove_container(&id)
        .map_err(|err| err.to_string())
}

#[tauri::command]
fn pull_image(state: tauri::State<AppState>, name: String) -> std::result::Result<(), String> {
    state
        .client
        .pull_image(&name)
        .map_err(|err| err.to_string())
}

#[tauri::command]
fn remove_image(state: tauri::State<AppState>, id: String) -> std::result::Result<(), String> {
    state
        .client
        .remove_image(&id)
        .map_err(|err| err.to_string())
}

#[tauri::command]
fn remove_volume(state: tauri::State<AppState>, name: String) -> std::result::Result<(), String> {
    state
        .client
        .remove_volume(&name)
        .map_err(|err| err.to_string())
}

#[tauri::command]
fn remove_network(state: tauri::State<AppState>, id: String) -> std::result::Result<(), String> {
    state
        .client
        .remove_network(&id)
        .map_err(|err| err.to_string())
}

#[tauri::command]
fn get_container_stats(
    state: tauri::State<AppState>,
    id: String,
) -> std::result::Result<ContainerStats, String> {
    state
        .client
        .container_stats(&id)
        .map_err(|err| err.to_string())
}

#[tauri::command]
fn start_container_logs(
    app: tauri::AppHandle,
    state: tauri::State<AppState>,
    containerId: String,
) -> std::result::Result<String, String> {
    let handle = state
        .client
        .start_logs_stream(app, &containerId)
        .map_err(|err| err.to_string())?;
    let stream_id = handle.stream_id.clone();
    state
        .log_streams
        .lock()
        .unwrap()
        .insert(stream_id.clone(), handle);
    Ok(stream_id)
}

#[tauri::command]
fn stop_container_logs(
    state: tauri::State<AppState>,
    streamId: String,
) -> std::result::Result<(), String> {
    if let Some(handle) = state.log_streams.lock().unwrap().remove(&streamId) {
        handle.cancel();
    }
    Ok(())
}

#[tauri::command]
fn open_terminal_session(
    app: tauri::AppHandle,
    state: tauri::State<AppState>,
    containerId: String,
) -> std::result::Result<String, String> {
    let handle = state
        .client
        .open_exec_session(app, &containerId)
        .map_err(|err| err.to_string())?;
    let session_id = handle.session_id.clone();
    state
        .exec_sessions
        .lock()
        .unwrap()
        .insert(session_id.clone(), handle);
    Ok(session_id)
}

#[tauri::command]
fn write_terminal_input(
    state: tauri::State<AppState>,
    sessionId: String,
    data: String,
) -> std::result::Result<(), String> {
    if let Some(handle) = state.exec_sessions.lock().unwrap().get(&sessionId) {
        handle.write(data.as_bytes()).map_err(|err| err.to_string())
    } else {
        Err("Terminal session not found".into())
    }
}

#[tauri::command]
fn resize_terminal(
    state: tauri::State<AppState>,
    sessionId: String,
    cols: u16,
    rows: u16,
) -> std::result::Result<(), String> {
    if let Some(handle) = state.exec_sessions.lock().unwrap().get(&sessionId) {
        handle.resize(cols, rows).map_err(|err| err.to_string())
    } else {
        Err("Terminal session not found".into())
    }
}

#[tauri::command]
fn close_terminal_session(
    state: tauri::State<AppState>,
    sessionId: String,
) -> std::result::Result<(), String> {
    if let Some(handle) = state.exec_sessions.lock().unwrap().remove(&sessionId) {
        handle.cancel();
    }
    Ok(())
}

#[tauri::command]
fn prune_docker(
    state: tauri::State<AppState>,
    kind: String,
) -> std::result::Result<String, String> {
    state.client.prune(&kind).map_err(|err| err.to_string())
}

fn main() {
    tauri::Builder::default()
        .manage(AppState {
            client: DockerClient::new(),
            log_streams: Mutex::new(std::collections::HashMap::new()),
            exec_sessions: Mutex::new(std::collections::HashMap::new()),
        })
        .invoke_handler(tauri::generate_handler![
            docker_health,
            list_containers,
            list_images,
            list_volumes,
            list_networks,
            inspect_container,
            inspect_volume,
            inspect_network,
            start_container,
            stop_container,
            restart_container,
            remove_container,
            pull_image,
            remove_image,
            remove_volume,
            remove_network,
            get_container_stats,
            start_container_logs,
            stop_container_logs,
            open_terminal_session,
            write_terminal_input,
            resize_terminal,
            close_terminal_session,
            prune_docker
        ])
        .setup(|app| {
            let health = app.state::<AppState>().client.health();
            if let Err(err) = health {
                let _ = app.emit_all("dockpilot://notify", format!("Docker unavailable: {err}"));
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running DockPilot");
}
