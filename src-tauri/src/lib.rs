mod engine;
mod listener;

use engine::{EngineConfig, SoundEngine};
use std::path::PathBuf;
use std::sync::Arc;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{Emitter, Manager, State, WebviewUrl, WebviewWindowBuilder, WindowEvent};

struct AppState {
    engine: Arc<SoundEngine>,
}

fn sync_sparks_windows(app: &tauri::AppHandle, enabled: bool) {
    for (label, win) in app.webview_windows() {
        if label.starts_with("sparks-") {
            if enabled {
                let _ = win.show();
                let _ = win.set_ignore_cursor_events(true);
            } else {
                let _ = win.hide();
            }
        }
    }
}

fn create_sparks_overlays(app: &tauri::AppHandle) {
    let monitors = app.available_monitors().unwrap_or_default();
    if monitors.is_empty() {
        if let Ok(win) = WebviewWindowBuilder::new(
            app,
            "sparks-0",
            WebviewUrl::App("index.html?mode=sparks".into()),
        )
        .title("TakTak Sparks Overlay")
        .position(0.0, 0.0)
        .inner_size(1920.0, 1080.0)
        .decorations(false)
        .transparent(true)
        .always_on_top(true)
        .skip_taskbar(true)
        .shadow(false)
        .resizable(false)
        .focused(false)
        .focusable(false)
        .visible(false)
        .build()
        {
            let _ = win.set_ignore_cursor_events(true);
        }
        return;
    }

    for (idx, m) in monitors.iter().enumerate() {
        let p = m.position();
        let s = m.size();
        let scale = m.scale_factor();
        let mx = p.x as f64 / scale;
        let my = p.y as f64 / scale;
        let mw = s.width as f64 / scale;
        let mh = s.height as f64 / scale;
        // Thin bottom strip (~38% of monitor height, resting just above the taskbar):
        // Cuts DWM/WebView2 alpha compositing cost by ~62% and launches sparks cleanly upward!
        let strip_h = (mh * 0.38).round().max(260.0);
        let strip_y = my + mh - strip_h;
        let label = format!("sparks-{idx}");

        if let Ok(win) = WebviewWindowBuilder::new(
            app,
            label,
            WebviewUrl::App("index.html?mode=sparks".into()),
        )
        .title("TakTak Sparks Overlay")
        .position(mx, strip_y)
        .inner_size(mw, strip_h)
        .decorations(false)
        .transparent(true)
        .always_on_top(true)
        .skip_taskbar(true)
        .shadow(false)
        .resizable(false)
        .focused(false)
        .focusable(false)
        .visible(false)
        .build()
        {
            let _ = win.set_ignore_cursor_events(true);
        }
    }
}

#[tauri::command]
fn get_config(state: State<'_, AppState>) -> EngineConfig {
    state.engine.config.lock().unwrap().clone()
}

#[tauri::command]
fn set_enabled(state: State<'_, AppState>, enabled: bool) -> EngineConfig {
    let mut cfg = state.engine.config.lock().unwrap();
    cfg.enabled = enabled;
    cfg.clone()
}

#[tauri::command]
fn set_volume(state: State<'_, AppState>, volume: f32) -> EngineConfig {
    let mut cfg = state.engine.config.lock().unwrap();
    cfg.volume = volume.clamp(0.0, 1.8);
    cfg.clone()
}

#[tauri::command]
fn set_pitch_variation(state: State<'_, AppState>, value: f32) -> EngineConfig {
    let mut cfg = state.engine.config.lock().unwrap();
    cfg.pitch_variation = value.clamp(0.0, 0.15);
    cfg.clone()
}

#[tauri::command]
fn set_key_up_enabled(state: State<'_, AppState>, enabled: bool) -> EngineConfig {
    let mut cfg = state.engine.config.lock().unwrap();
    cfg.key_up_enabled = enabled;
    cfg.clone()
}

#[tauri::command]
fn set_pack(state: State<'_, AppState>, pack_id: String) -> EngineConfig {
    state.engine.set_pack(pack_id);
    state.engine.config.lock().unwrap().clone()
}

#[tauri::command]
fn set_effects_enabled(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    enabled: bool,
) -> EngineConfig {
    let next = {
        let mut cfg = state.engine.config.lock().unwrap();
        cfg.effects_enabled = enabled;
        cfg.clone()
    };
    sync_sparks_windows(&app, enabled);
    next
}

#[tauri::command]
fn set_effect_style(state: State<'_, AppState>, style: String) -> EngineConfig {
    let valid = match style.as_str() {
        "fire" | "electric" | "neon" | "plasma" => style,
        _ => "fire".to_string(),
    };
    let mut cfg = state.engine.config.lock().unwrap();
    cfg.effect_style = valid;
    cfg.clone()
}

#[tauri::command]
fn set_effect_intensity(state: State<'_, AppState>, value: f32) -> EngineConfig {
    let mut cfg = state.engine.config.lock().unwrap();
    cfg.effect_intensity = value.clamp(0.4, 2.0);
    cfg.clone()
}

#[tauri::command]
fn trigger_test_spark(app: tauri::AppHandle, state: State<'_, AppState>) {
    let (style, intensity) = {
        let cfg = state.engine.config.lock().unwrap();
        (cfg.effect_style.clone(), cfg.effect_intensity)
    };
    let (label, nx, ny) = listener::resolve_cursor_target(&app);
    let _ = app.emit_to(
        label.as_str(),
        "taktak://spark",
        listener::SparkPayload {
            target: label.clone(),
            style,
            intensity,
            nx,
            ny,
            is_special: true,
        },
    );
}

#[tauri::command]
fn preview_key(state: State<'_, AppState>, key: String, is_up: bool) {
    state.engine.preview(key, is_up);
}

fn resolve_sounds_dir(app: &tauri::App) -> PathBuf {
    let mut candidates: Vec<PathBuf> = Vec::new();

    if let Ok(res_dir) = app.path().resource_dir() {
        candidates.push(res_dir.join("sounds"));
        candidates.push(res_dir.join("_up_").join("public").join("sounds"));
    }

    if let Ok(exe_path) = std::env::current_exe() {
        let mut cur = exe_path.parent();
        for _ in 0..5 {
            if let Some(dir) = cur {
                candidates.push(dir.join("sounds"));
                candidates.push(dir.join("public").join("sounds"));
                cur = dir.parent();
            } else {
                break;
            }
        }
    }

    candidates.push(PathBuf::from("public").join("sounds"));
    candidates.push(PathBuf::from("..").join("public").join("sounds"));

    for c in &candidates {
        if c.join("real").exists() {
            return c.clone();
        }
    }

    eprintln!(
        "[taktak] WARN: could not locate sounds/real in any candidate path: {:?}",
        candidates
    );
    PathBuf::from("..").join("public").join("sounds")
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            let sounds_dir = resolve_sounds_dir(app);
            let engine = Arc::new(SoundEngine::new(sounds_dir));

            create_sparks_overlays(&app.handle());
            listener::spawn_global_listener(Arc::clone(&engine), app.handle().clone());

            app.manage(AppState {
                engine: Arc::clone(&engine),
            });

            let toggle_item = MenuItem::with_id(app, "toggle", "Toggle Sound", true, None::<&str>)?;
            let toggle_fx_item =
                MenuItem::with_id(app, "toggle_fx", "Toggle Typing Effects", true, None::<&str>)?;
            let show_item = MenuItem::with_id(app, "show", "Open TakTak", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu =
                Menu::with_items(app, &[&toggle_item, &toggle_fx_item, &show_item, &quit_item])?;

            let engine_for_menu = Arc::clone(&engine);
            let mut tray_builder = TrayIconBuilder::with_id("taktak-tray")
                .menu(&menu)
                .tooltip("TakTak — Mechanical Keyboard Sound & Sparks")
                .show_menu_on_left_click(false)
                .on_menu_event(move |app, event| match event.id.as_ref() {
                    "toggle" => {
                        let mut cfg = engine_for_menu.config.lock().unwrap();
                        cfg.enabled = !cfg.enabled;
                    }
                    "toggle_fx" => {
                        let next_fx = {
                            let mut cfg = engine_for_menu.config.lock().unwrap();
                            cfg.effects_enabled = !cfg.effects_enabled;
                            cfg.effects_enabled
                        };
                        sync_sparks_windows(app, next_fx);
                    }
                    "show" => {
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.show();
                            let _ = window.set_focus();
                        }
                    }
                    "quit" => {
                        app.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        let app = tray.app_handle();
                        if let Some(window) = app.get_webview_window("main") {
                            if window.is_visible().unwrap_or(false) {
                                let _ = window.hide();
                            } else {
                                let _ = window.show();
                                let _ = window.set_focus();
                            }
                        }
                    }
                });

            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            } else {
                eprintln!("[taktak] WARN: default_window_icon is None, tray icon may be blank");
            }

            let tray = tray_builder.build(app)?;
            app.manage(tray);

            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() == "main" {
                if let WindowEvent::CloseRequested { api, .. } = event {
                    let _ = window.hide();
                    api.prevent_close();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            get_config,
            set_enabled,
            set_volume,
            set_pitch_variation,
            set_key_up_enabled,
            set_pack,
            set_effects_enabled,
            set_effect_style,
            set_effect_intensity,
            trigger_test_spark,
            preview_key
        ])
        .run(tauri::generate_context!())
        .expect("error while running TakTak");
}
