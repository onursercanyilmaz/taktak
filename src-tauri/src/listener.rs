use crate::engine::SoundEngine;
use rdev::{listen, Event, EventType, Key};
use std::collections::HashMap;
use std::sync::Arc;
use std::thread;
use std::time::{Duration, Instant};

/// Maps an OS key strictly to its mechanical key sprite name for acoustic playback.
/// TakTak NEVER logs, stores, or transmits typed text.
fn key_to_sprite_name(key: Key) -> String {
    format!("{:?}", key)
}

pub fn spawn_global_listener(engine: Arc<SoundEngine>) {
    thread::spawn(move || {
        // Store last event timestamp per held key. If Windows swallows a KeyRelease
        // (Alt+Tab, UAC, focus loss), auto-expire after 600ms so keys never get permanently muted.
        let mut held_keys: HashMap<Key, Instant> = HashMap::new();
        let stale_timeout = Duration::from_millis(600);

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
