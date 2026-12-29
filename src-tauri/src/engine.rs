use rand::Rng;
use rodio::cpal::traits::{DeviceTrait, HostTrait};
use rodio::{Decoder, OutputStream, OutputStreamHandle, Source};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs::File;
use std::io::BufReader;
use std::path::{Path, PathBuf};
use std::sync::{mpsc, Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EngineConfig {
    pub enabled: bool,
    pub pack_id: String,
    pub volume: f32,
    pub pitch_variation: f32,
    pub key_up_enabled: bool,
    pub effects_enabled: bool,
    pub effect_style: String,
    pub effect_intensity: f32,
}

impl Default for EngineConfig {
    fn default() -> Self {
        Self {
            enabled: true,
            pack_id: "eg-oreo".to_string(),
            volume: 0.9,
            pitch_variation: 0.03,
            key_up_enabled: true,
            effects_enabled: true,
            effect_style: "fire".to_string(),
            effect_intensity: 1.0,
        }
    }
}

#[derive(Debug, Deserialize)]
struct SpriteConfig {
    defines: HashMap<String, [u64; 2]>,
}

struct SpriteAudio {
    samples: Arc<Vec<f32>>,
    channels: u16,
    sample_rate: u32,
    defines: HashMap<String, [u64; 2]>,
    fallback_keys: Vec<String>,
}

/// Zero-copy slice source over an in-memory decoded PCM sprite buffer
/// with tiny edge fades to eliminate slice clicks/pops.
struct SliceSource {
    samples: Arc<Vec<f32>>,
    start: usize,
    pos: usize,
    end: usize,
    channels: u16,
    sample_rate: u32,
    fade_samples: usize,
}

impl Iterator for SliceSource {
    type Item = f32;

    #[inline]
    fn next(&mut self) -> Option<Self::Item> {
        if self.pos < self.end {
            let mut s = self.samples[self.pos];
            let rel = self.pos - self.start;
            let rem = self.end - self.pos;
            if self.fade_samples > 0 {
                if rel < self.fade_samples {
                    s *= rel as f32 / self.fade_samples as f32;
                } else if rem < self.fade_samples {
                    s *= rem as f32 / self.fade_samples as f32;
                }
            }
            self.pos += 1;
            Some(s)
        } else {
            None
        }
    }
}

impl Source for SliceSource {
    fn current_frame_len(&self) -> Option<usize> {
        Some(self.end.saturating_sub(self.pos))
    }

    fn channels(&self) -> u16 {
        self.channels
    }

    fn sample_rate(&self) -> u32 {
        self.sample_rate
    }

    fn total_duration(&self) -> Option<Duration> {
        let frames = self.end.saturating_sub(self.pos) / (self.channels.max(1) as usize);
        Some(Duration::from_secs_f64(frames as f64 / self.sample_rate as f64))
    }
}

enum AudioMsg {
    Play { key: String, is_up: bool, force: bool },
    SetPack { id: String },
    CachePack { id: String, sprite: SpriteAudio },
}

const BUILTIN_PACKS: &[&str] = &[
    "eg-oreo",
    "cherrymx-blue-pbt",
    "cherrymx-brown-pbt",
    "cherrymx-red-pbt",
    "cherrymx-black-pbt",
    "eg-crystal-purple",
];

pub struct SoundEngine {
    pub config: Arc<Mutex<EngineConfig>>,
    tx: mpsc::Sender<AudioMsg>,
}

fn load_sprite_pack(sounds_root: &Path, pack_id: &str) -> Option<SpriteAudio> {
    let dir = sounds_root.join("real").join(pack_id);
    let config_path = dir.join("config.json");
    let audio_path = dir.join("sound.ogg");

    eprintln!(
        "[taktak] loading pack '{}' from {:?} (cfg={}, ogg={})",
        pack_id,
        dir,
        config_path.exists(),
        audio_path.exists()
    );

    if !config_path.exists() || !audio_path.exists() {
        eprintln!("[taktak] ERROR: missing pack files in {:?}", dir);
        return None;
    }

    let cfg_bytes = match std::fs::read(&config_path) {
        Ok(b) => b,
        Err(e) => {
            eprintln!("[taktak] ERROR: failed to read config.json: {}", e);
            return None;
        }
    };
    let sprite_cfg: SpriteConfig = match serde_json::from_slice(&cfg_bytes) {
        Ok(c) => c,
        Err(e) => {
            eprintln!("[taktak] ERROR: failed to parse config.json: {}", e);
            return None;
        }
    };

    let file = match File::open(&audio_path) {
        Ok(f) => f,
        Err(e) => {
            eprintln!("[taktak] ERROR: failed to open sound.ogg: {}", e);
            return None;
        }
    };
    let decoder = match Decoder::new(BufReader::new(file)) {
        Ok(d) => d,
        Err(e) => {
            eprintln!("[taktak] ERROR: failed to decode sound.ogg: {:?}", e);
            return None;
        }
    };
    let channels = decoder.channels();
    let sample_rate = decoder.sample_rate();
    let samples: Vec<f32> = decoder.convert_samples::<f32>().collect();

    if samples.is_empty() || sprite_cfg.defines.is_empty() {
        eprintln!(
            "[taktak] ERROR: empty pack data (samples={}, defines={})",
            samples.len(),
            sprite_cfg.defines.len()
        );
        return None;
    }

    eprintln!(
        "[taktak] loaded pack '{}': {} samples, {} ch, {} Hz, {} keys",
        pack_id,
        samples.len(),
        channels,
        sample_rate,
        sprite_cfg.defines.len()
    );

    let fallback_keys: Vec<String> = sprite_cfg
        .defines
        .keys()
        .filter(|k| k.starts_with("Key"))
        .cloned()
        .collect();

    Some(SpriteAudio {
        samples: Arc::new(samples),
        channels,
        sample_rate,
        defines: sprite_cfg.defines,
        fallback_keys,
    })
}

fn current_default_device_name() -> Option<String> {
    rodio::cpal::default_host()
        .default_output_device()
        .and_then(|d| d.name().ok())
}

fn open_output_stream() -> Option<(OutputStream, OutputStreamHandle, Option<String>)> {
    let dev_name = current_default_device_name();
    match OutputStream::try_default() {
        Ok((stream, handle)) => {
            eprintln!("[taktak] audio OutputStream opened on {:?}", dev_name);
            Some((stream, handle, dev_name))
        }
        Err(e) => {
            eprintln!("[taktak] ERROR: OutputStream::try_default failed: {:?}", e);
            None
        }
    }
}

fn play_slice(
    handle: &OutputStreamHandle,
    sprite: &SpriteAudio,
    offset_ms: u64,
    duration_ms: u64,
    volume: f32,
    speed: f32,
) -> bool {
    let ch = sprite.channels.max(1) as usize;
    let sr = sprite.sample_rate as f64;
    let start_frame = ((offset_ms as f64 / 1000.0) * sr) as usize;
    let len_frames = ((duration_ms as f64 / 1000.0) * sr) as usize;

    let start = (start_frame * ch).min(sprite.samples.len());
    let end = (start + len_frames * ch).min(sprite.samples.len());
    if start >= end {
        return true;
    }

    // 2ms fade-in/out avoids pops on mid-waveform key-up slices
    let fade_samples = ((sr * 0.002) as usize * ch).min((end - start) / 4);

    let src = SliceSource {
        samples: Arc::clone(&sprite.samples),
        start,
        pos: start,
        end,
        channels: sprite.channels,
        sample_rate: sprite.sample_rate,
        fade_samples,
    };

    // Play directly on the mixer with zero per-keystroke Sink allocation overhead
    let source = src
        .speed(speed.clamp(0.8, 1.25))
        .amplify(volume.clamp(0.0, 1.8));
    match handle.play_raw(source) {
        Ok(()) => true,
        Err(e) => {
            eprintln!("[taktak] ERROR: play_raw failed: {:?}", e);
            false
        }
    }
}

impl SoundEngine {
    pub fn new(sounds_root: PathBuf) -> Self {
        let config = Arc::new(Mutex::new(EngineConfig::default()));
        let config_clone = Arc::clone(&config);
        let (tx, rx) = mpsc::channel::<AudioMsg>();
        let tx_preload = tx.clone();
        let root_preload = sounds_root.clone();

        eprintln!("[taktak] SoundEngine starting with root: {:?}", sounds_root);

        // Preload all packs in parallel background threads so switching is instant (0 ms)
        // and decoding never blocks the audio playback thread.
        for &pack_id in BUILTIN_PACKS {
            let root = root_preload.clone();
            let tx_p = tx_preload.clone();
            let id = pack_id.to_string();
            thread::spawn(move || {
                if let Some(sprite) = load_sprite_pack(&root, &id) {
                    let _ = tx_p.send(AudioMsg::CachePack { id, sprite });
                }
            });
        }

        thread::spawn(move || {
            let mut audio_out = open_output_stream();
            let mut last_device_check = Instant::now();
            let device_check_interval = Duration::from_secs(2);

            let mut cache: HashMap<String, SpriteAudio> = HashMap::new();
            let mut active_pack = config_clone.lock().unwrap().pack_id.clone();

            let mut rng = rand::thread_rng();

            while let Ok(msg) = rx.recv() {
                match msg {
                    AudioMsg::CachePack { id, sprite } => {
                        cache.insert(id, sprite);
                    }
                    AudioMsg::SetPack { id } => {
                        active_pack = id.clone();
                        if cache.contains_key(&id) {
                            eprintln!("[taktak] active pack switched to '{}' (instant)", active_pack);
                        } else {
                            let root = sounds_root.clone();
                            let tx_bg = tx_preload.clone();
                            let id_bg = id.clone();
                            eprintln!("[taktak] active pack '{}' still loading in background...", active_pack);
                            thread::spawn(move || {
                                if let Some(sprite) = load_sprite_pack(&root, &id_bg) {
                                    let _ = tx_bg.send(AudioMsg::CachePack { id: id_bg, sprite });
                                }
                            });
                        }
                    }
                    AudioMsg::Play { key, is_up, force } => {
                        let cfg = config_clone.lock().unwrap().clone();
                        if !force && !cfg.enabled {
                            continue;
                        }
                        if !force && is_up && !cfg.key_up_enabled {
                            continue;
                        }

                        // Auto-reconnect if default output device changed or disconnected
                        let now = Instant::now();
                        if audio_out.is_none() || now.duration_since(last_device_check) >= device_check_interval {
                            last_device_check = now;
                            let current_dev = current_default_device_name();
                            let needs_reopen = match &audio_out {
                                None => true,
                                Some((_, _, opened_dev)) => opened_dev != &current_dev,
                            };
                            if needs_reopen {
                                eprintln!(
                                    "[taktak] audio device changed or lost; reopening stream on {:?}",
                                    current_dev
                                );
                                drop(audio_out.take());
                                audio_out = open_output_stream();
                            }
                        }

                        let Some(sprite) = cache.get(&active_pack) else {
                            continue;
                        };

                        let slice = sprite.defines.get(&key).copied().or_else(|| {
                            if !sprite.fallback_keys.is_empty() {
                                let idx = rng.gen_range(0..sprite.fallback_keys.len());
                                sprite.defines.get(&sprite.fallback_keys[idx]).copied()
                            } else {
                                sprite.defines.values().next().copied()
                            }
                        });

                        if let Some([offset_ms, duration_ms]) = slice {
                            let jitter = if cfg.pitch_variation > 0.0 {
                                rng.gen_range(-cfg.pitch_variation..=cfg.pitch_variation)
                            } else {
                                0.0
                            };
                            let (vol, speed, play_off, play_dur) = if is_up {
                                let tail_off = offset_ms + (duration_ms as f64 * 0.58) as u64;
                                let tail_dur = (duration_ms as f64 * 0.42).max(28.0) as u64;
                                (cfg.volume * 0.28, 1.09 + jitter, tail_off, tail_dur)
                            } else {
                                (cfg.volume, 1.0 + jitter, offset_ms, duration_ms)
                            };

                            let played_ok = if let Some((_, ref handle, _)) = audio_out {
                                play_slice(handle, sprite, play_off, play_dur, vol, speed)
                            } else {
                                false
                            };

                            if !played_ok {
                                eprintln!("[taktak] retrying after reopening audio stream...");
                                drop(audio_out.take());
                                audio_out = open_output_stream();
                                if let Some((_, ref handle, _)) = audio_out {
                                    let _ = play_slice(handle, sprite, play_off, play_dur, vol, speed);
                                }
                            }
                        }
                    }
                }
            }
        });

        Self { config, tx }
    }

    pub fn trigger(&self, key: String, is_up: bool) {
        let _ = self.tx.send(AudioMsg::Play { key, is_up, force: false });
    }

    pub fn preview(&self, key: String, is_up: bool) {
        let _ = self.tx.send(AudioMsg::Play { key, is_up, force: true });
    }

    pub fn set_pack(&self, id: String) {
        {
            let mut cfg = self.config.lock().unwrap();
            cfg.pack_id = id.clone();
        }
        let _ = self.tx.send(AudioMsg::SetPack { id });
    }
}
