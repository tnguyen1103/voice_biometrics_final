"""
Voice engine using Resemblyzer for speaker embedding + cosine similarity.

webrtcvad cannot be compiled on this machine (no MSVC build tools), so we
replace resemblyzer's preprocess_wav with a librosa-based equivalent that
uses energy-based silence trimming instead of WebRTC VAD.
"""

import numpy as np
import librosa
from pathlib import Path
from resemblyzer import VoiceEncoder

# Resemblyzer's required sample rate
SAMPLE_RATE = 16000

# Load encoder once at import — expensive (~2s), must not reload per request
encoder = VoiceEncoder()

AUDIO_DIR = Path(__file__).parent / "audio"
ENROLLED_EMB = AUDIO_DIR / "enrolled.npy"


def preprocess(wav_path: Path) -> np.ndarray:
    """Load audio, resample to 16kHz, trim silence, and normalize volume."""
    wav, sr = librosa.load(str(wav_path), sr=SAMPLE_RATE, mono=True)

    # Trim leading/trailing silence (energy-based, replaces webrtcvad)
    wav, _ = librosa.effects.trim(wav, top_db=20)

    # Normalize to -30 dBFS (matches resemblyzer's default)
    rms = np.sqrt(np.mean(wav ** 2))
    if rms > 0:
        target_rms = 10 ** (-30 / 20)   # -30 dBFS → linear RMS
        wav = wav * (target_rms / rms)

    return wav.astype(np.float32)


def get_embedding(wav_path: Path) -> np.ndarray:
    wav = preprocess(wav_path)
    if len(wav) < SAMPLE_RATE * 0.5:  # less than 0.5s of audio after trimming
        raise ValueError("Audio is too short or silent — please speak for at least 2 seconds.")
    return encoder.embed_utterance(wav)


def enroll(wav_path: Path) -> dict:
    AUDIO_DIR.mkdir(exist_ok=True)
    embedding = get_embedding(wav_path)
    np.save(ENROLLED_EMB, embedding)
    return {"result": "enrolled"}


def verify(wav_path: Path, threshold: float = 0.82) -> dict:
    if not ENROLLED_EMB.exists():
        return {"result": "Unsafe", "error": "No enrolled voice found. Please enroll first."}

    enrolled_emb = np.load(ENROLLED_EMB)
    current_emb = get_embedding(wav_path)

    norm_e = np.linalg.norm(enrolled_emb)
    norm_c = np.linalg.norm(current_emb)

    if norm_e == 0 or norm_c == 0:
        return {"result": "Unsafe", "error": "Could not compute embedding — audio may be too short or silent."}

    similarity = float(np.dot(enrolled_emb, current_emb) / (norm_e * norm_c))
    result = "Safe" if similarity >= threshold else "Unsafe"
    return {"result": result, "similarity": round(similarity, 4)}
