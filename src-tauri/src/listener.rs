use crate::engine::SoundEngine;
use rdev::{listen, Event, EventType, Key};
use serde::Serialize;
use std::collections::HashMap;
use std::sync::Arc;
use std::thread;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SparkPayload {
    pub target: String,
    pub style: String,
    pub intensity: f32,
    /// Normalized cursor position (0.0..1.0) on the target monitor.
    /// Never contains any typed character or text.
    pub nx: f64,
    pub ny: f64,
    pub is_special: bool,
}

/// Maps an OS key strictly to its mechanical key sprite name for acoustic playback.
/// TakTak NEVER logs, stores, or transmits typed text.
fn key_to_sprite_name(key: Key) -> String {
    format!("{:?}", key)
}

fn is_power_key(key: &Key) -> bool {
    matches!(key, Key::Return | Key::Space | Key::Backspace)
}

/// Returns `(overlay_label, normalized_x, normalized_y)` for the bottom-edge fountain strip.
/// Sparks launch from random horizontal positions along the bottom of the screen
/// instead of wherever the mouse happens to be parked!
pub fn resolve_cursor_target(app: &AppHandle) -> (String, f64, f64) {
    let mut target_label = "sparks-0".to_string();
    if let Ok(monitors) = app.available_monitors() {
        if let Ok(pos) = app.cursor_position() {
            for (idx, mon) in monitors.iter().enumerate() {
                let origin = mon.position();
                let size = mon.size();
                let min_x = origin.x as f64;
                let min_y = origin.y as f64;
                let max_x = min_x + size.width as f64;
                let max_y = min_y + size.height as f64;
                if pos.x >= min_x && pos.x < max_x && pos.y >= min_y && pos.y < max_y {
                    target_label = format!("sparks-{idx}");
                    break;
                }
            }
        }
    }
    // Random bottom-edge X across 10%..90% of screen width, launching upward from bottom edge (ny = 0.88)
    let mut rng = rand::thread_rng();
    let nx = rand::Rng::gen_range(&mut rng, 0.10..0.90);
    let ny = 0.88;
    (target_label, nx, ny)
}

pub fn spawn_global_listener(engine: Arc<SoundEngine>, app_handle: AppHandle) {
    thread::spawn(move || {
        // Store last event timestamp per held key. If Windows swallows a KeyRelease
        // (Alt+Tab, UAC, focus loss), auto-expire after 600ms so keys never get permanently muted.
        let mut held_keys: HashMap<Key, Instant> = HashMap::new();
        let stale_timeout = Duration::from_millis(600);
        let mut last_spark = Instant::now() - Duration::from_secs(1);

        eprintln!("[taktak] global keyboard listener starting...");

        if let Err(err) = listen(move |event: Event| {
            let now = Instant::now();
            match event.event_type {
                EventType::KeyPress(key) => {
                    let is_fresh = match held_keys.get(&key) {
                        None => true,
                        Some(&last) => now.duration_since(last) > stale_timeout,
                    };
                    held_keys.insert(key, now);
                    if is_fresh {
                        engine.trigger(key_to_sprite_name(key), false);

                        // Throttle IPC emission cleanly (~28 Hz max) to prevent WebView2 stutter.
                        let (fx_on, style, intensity) = {
                            let cfg = engine.config.lock().unwrap();
                            (
                                cfg.effects_enabled,
                                cfg.effect_style.clone(),
                                cfg.effect_intensity,
                            )
                        };
                        if fx_on && now.duration_since(last_spark) >= Duration::from_millis(55) {
                            last_spark = now;
                            let (label, nx, ny) = resolve_cursor_target(&app_handle);
                            let _ = app_handle.emit_to(
                                label.as_str(),
                                "taktak://spark",
                                SparkPayload {
                                    target: label.clone(),
                                    style,
                                    intensity,
                                    nx,
                                    ny,
                                    is_special: is_power_key(&key),
                                },
                            );
                        }
                    }
                }
                EventType::KeyRelease(key) => {
                    if held_keys.remove(&key).is_some() {
                        engine.trigger(key_to_sprite_name(key), true);
                    }
                }
                _ => {}
            }
        }) {
            eprintln!("[taktak] ERROR: rdev::listen failed: {:?}", err);
        }
    });
}
