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
    pub style: String,
    pub intensity: f32,
    /// Optional normalized cursor position (0.0..1.0) on primary monitor.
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

                        // Throttle spark emission to ~40 Hz max so rapid typing stays silky smooth.
                        let (fx_on, style, intensity) = {
                            let cfg = engine.config.lock().unwrap();
                            (
                                cfg.effects_enabled,
                                cfg.effect_style.clone(),
                                cfg.effect_intensity,
                            )
                        };
                        if fx_on && now.duration_since(last_spark) >= Duration::from_millis(24) {
                            last_spark = now;
                            let (nx, ny) = match app_handle
                                .cursor_position()
                                .ok()
                                .zip(app_handle.primary_monitor().ok().flatten())
                            {
                                Some((pos, mon)) => {
                                    let size = mon.size();
                                    let origin = mon.position();
                                    let x = ((pos.x - origin.x as f64) / size.width.max(1) as f64)
                                        .clamp(0.06, 0.94);
                                    let y = ((pos.y - origin.y as f64) / size.height.max(1) as f64)
                                        .clamp(0.10, 0.92);
                                    (x, y)
                                }
                                None => (0.5, 0.62),
                            };
                            let _ = app_handle.emit_to(
                                "sparks",
                                "taktak://spark",
                                SparkPayload {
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
