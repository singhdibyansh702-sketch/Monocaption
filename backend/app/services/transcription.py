import re
import unicodedata
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Optional

import httpx

from app.core.config import get_settings


@dataclass
class WordTiming:
    text: str
    start_ms: int
    end_ms: int
    confidence: Optional[float] = None


@dataclass
class TranscriptionResult:
    provider: str
    model_name: str
    language_mode: str
    raw_text: str
    words: List[WordTiming] = field(default_factory=list)
    is_mock: bool = False


_CONSONANTS = {
    "क": "k", "ख": "kh", "ग": "g", "घ": "gh", "ङ": "ng",
    "च": "ch", "छ": "chh", "ज": "j", "झ": "jh", "ञ": "ny",
    "ट": "t", "ठ": "th", "ड": "d", "ढ": "dh", "ण": "n",
    "त": "t", "थ": "th", "द": "d", "ध": "dh", "न": "n",
    "प": "p", "फ": "ph", "ब": "b", "भ": "bh", "म": "m",
    "य": "y", "र": "r", "ल": "l", "व": "v", "श": "sh",
    "ष": "sh", "स": "s", "ह": "h",
    "क़": "q", "ख़": "kh", "ग़": "gh", "ज़": "z", "फ़": "f", "ड़": "r", "ढ़": "rh",
}

_INDEPENDENT_VOWELS = {
    "अ": "a", "आ": "aa", "इ": "i", "ई": "ee", "उ": "u", "ऊ": "oo",
    "ऋ": "ri", "ए": "e", "ऐ": "ai", "ओ": "o", "औ": "au",
}

_MATRAS = {
    "ा": "aa", "ि": "i", "ी": "ee", "ु": "u", "ू": "oo",
    "ृ": "ri", "े": "e", "ै": "ai", "ो": "o", "ौ": "au",
    "ं": "n", "ँ": "n", "ः": "h", "ॉ": "o", "ॅ": "e",
}

# Colloquial Roman Hinglish lexicon + restoration of English loanwords
_COMMON_HINGLISH_LEXICON = {
    # Hindi pronouns, auxiliaries, postpositions, common verbs & words
    "आज": "aaj", "हम": "hum", "एक": "ek", "मैं": "main", "तुम": "tum",
    "आप": "aap", "आपको": "aapko", "आपका": "aapka", "आपकी": "aapki", "आपके": "aapke",
    "यह": "yeh", "ये": "ye", "वह": "woh", "वो": "woh",
    "है": "hai", "हैं": "hain", "था": "tha", "थी": "thi", "थे": "the",
    "हूँ": "hoon", "हूं": "hoon", "हो": "ho", "होगा": "hoga", "होंगे": "honge",
    "होता": "hota", "होती": "hoti", "होते": "hote",
    "और": "aur", "या": "ya", "कि": "ki", "की": "ki", "के": "ke", "का": "ka",
    "को": "ko", "में": "mein", "से": "se", "पर": "par", "पे": "pe", "ने": "ne",
    "नहीं": "nahi", "नही": "nahi", "क्या": "kya", "क्यों": "kyun", "क्योंकि": "kyunki",
    "कैसे": "kaise", "कैसा": "kaisa", "कैसी": "kaisi",
    "करेंगे": "karenge", "करते": "karte", "करना": "karna", "करने": "karne", "करो": "karo", "कर": "kar",
    "नया": "naya", "नई": "nayi", "नए": "naye", "बहुत": "bahut", "अच्छा": "accha", "अच्छे": "acche",
    "ठीक": "theek", "बात": "baat", "बारे": "baare", "लोग": "log", "लोगों": "logon",
    "सब": "sab", "सभी": "sabhi", "कुछ": "kuch", "भी": "bhi", "तो": "toh", "ही": "hi",
    "अभी": "abhi", "फिर": "phir", "लेकिन": "lekin", "अगर": "agar", "जब": "jab", "तब": "tab",
    "यहाँ": "yahan", "यहां": "yahan", "वहाँ": "wahan", "वहां": "wahan",
    "अपने": "apne", "अपना": "apna", "अपनी": "apni", "साथ": "saath", "लिए": "liye",
    "देते": "dete", "लेते": "lete", "सकते": "sakte", "सकता": "sakta", "चाहिए": "chahiye",
    "रहा": "raha", "रहे": "rahe", "रही": "rahi", "देखो": "dekho", "सुनो": "suno",
    "चलो": "chalo", "दोस्तों": "doston", "भाई": "bhai", "शुरू": "shuru",
    "स्वागत": "swagat", "चाय": "chai", "चर्चा": "charcha", "पता": "pata",
    "समझेंगे": "samjhenge", "समझना": "samajhna", "बताएंगे": "batayenge", "बनाएंगे": "banayenge",
    "बन": "ban", "जाएंगे": "jayenge", "जाते": "jaate", "आते": "aate", "कहता": "kehta",
    "मेरा": "mera", "मेरे": "mere", "मेरी": "meri", "हमारा": "hamara", "हमारे": "hamare",
    # English loanwords commonly written in Devanagari by ASR
    "न्यू": "new", "न्यूव": "new",
    "बिजनेस": "business", "बिजनिस": "business", "बिज़नेस": "business",
    "स्टार्ट": "start", "आइडिया": "idea", "डिस्कस": "discuss",
    "गाइस": "guys", "गाइज": "guys", "गाइज़": "guys",
    "एआई": "AI", "टूल्स": "tools", "टूल": "tool",
    "वीडियो": "video", "वीडियोज": "videos", "वीडियोज़": "videos",
    "कन्वरजेशन": "conversation", "कन्वर्सेशन": "conversation",
    "सीरीज": "series", "सीरीज़": "series", "स्रीज": "series",
    "चैनल": "channel", "सब्सक्राइब": "subscribe", "कमेंट": "comment",
    "शेयर": "share", "लाइक": "like", "प्रोडक्ट": "product",
    "मार्केटिंग": "marketing", "कंटेंट": "content", "क्रिएटर": "creator",
    "क्रिएटर्स": "creators", "रील": "reel", "रील्स": "reels", "शॉर्ट्स": "shorts",
    "पॉडकास्ट": "podcast", "ऑनलाइन": "online", "ऐप": "app", "सॉफ्टवेयर": "software",
}

_HAS_DEVANAGARI = re.compile(r"[\u0900-\u097F]")


def transliterate_devanagari_word(word: str) -> str:
    """Convert Devanagari token into natural Romanized Hinglish while preserving English & punctuation."""
    word = unicodedata.normalize("NFC", word)
    leading = ""
    trailing = ""
    core = word
    while core and not core[0].isalnum() and not _HAS_DEVANAGARI.match(core[0]):
        leading += core[0]
        core = core[1:]
    while core and not core[-1].isalnum() and not _HAS_DEVANAGARI.match(core[-1]):
        if core[-1] == "।":
            trailing = "." + trailing
        else:
            trailing = core[-1] + trailing
        core = core[:-1]

    if not core or not _HAS_DEVANAGARI.search(core):
        return word

    if core in _COMMON_HINGLISH_LEXICON:
        return leading + _COMMON_HINGLISH_LEXICON[core] + trailing

    out: List[str] = []
    i = 0
    n = len(core)
    while i < n:
        ch = core[i]
        if i + 1 < n and core[i : i + 2] in _CONSONANTS:
            ch = core[i : i + 2]
            i += 1
        if ch in _CONSONANTS:
            base = _CONSONANTS[ch]
            next_ch = core[i + 1] if i + 1 < n else ""
            if next_ch == "्":
                out.append(base)
                i += 2
                continue
            elif next_ch in _MATRAS:
                out.append(base + _MATRAS[next_ch])
                i += 2
                continue
            else:
                # Apply medial & final schwa deletion heuristically for natural Hinglish
                is_final = i >= n - 1
                has_later_vowel = (
                    i + 2 < n and core[i + 1] in _CONSONANTS and core[i + 2] in _MATRAS
                )
                if is_final or (i >= 1 and has_later_vowel and out):
                    out.append(base)
                else:
                    out.append(base + "a")
        elif ch in _INDEPENDENT_VOWELS:
            out.append(_INDEPENDENT_VOWELS[ch])
        elif ch in _MATRAS:
            out.append(_MATRAS[ch])
        elif ch == "्":
            pass
        elif ch == "।":
            out.append(".")
        else:
            out.append(ch)
        i += 1

    return leading + "".join(out) + trailing


def _apply_sentence_casing(tokens: List[str]) -> List[str]:
    out: List[str] = []
    at_sentence_start = True
    for tok in tokens:
        if not tok:
            continue
        if at_sentence_start and tok[0].islower():
            tok = tok[0].upper() + tok[1:]
        out.append(tok)
        at_sentence_start = tok.endswith((".", "!", "?"))
    return out


def normalize_hinglish_text(text: str) -> str:
    tokens = [transliterate_devanagari_word(t) for t in text.split()]
    return " ".join(_apply_sentence_casing(tokens))


def _prompt_for_mode(language_mode: str) -> tuple[str, str]:
    if language_mode == "english":
        return "en", "Clear English transcript with natural punctuation."
    if language_mode == "hindi":
        return "hi", "नमस्ते, आज हम एक नए विषय पर बात करेंगे।"
    # Hinglish: style-only mixed Devanagari + English prompt keeps Whisper transcribing Hindi
    # accurately while preserving English words without biasing content nouns.
    return "hi", "नमस्ते, आज हम एक important topic पर बात करेंगे।"


class BaseASRProvider(ABC):
    name: str = "base"

    @abstractmethod
    def transcribe(self, audio_path: Path, language_mode: str) -> TranscriptionResult:
        raise NotImplementedError


class FasterWhisperProvider(BaseASRProvider):
    name = "faster_whisper"
    _model_cache: Dict[str, Any] = {}

    def _get_model(self):
        settings = get_settings()
        key = f"{settings.WHISPER_MODEL_SIZE}:{settings.WHISPER_DEVICE}:{settings.WHISPER_COMPUTE_TYPE}"
        if key not in self._model_cache:
            from faster_whisper import WhisperModel

            try:
                self._model_cache[key] = WhisperModel(
                    settings.WHISPER_MODEL_SIZE,
                    device=settings.WHISPER_DEVICE,
                    compute_type=settings.WHISPER_COMPUTE_TYPE,
                    local_files_only=True,
                )
            except Exception:
                self._model_cache[key] = WhisperModel(
                    settings.WHISPER_MODEL_SIZE,
                    device=settings.WHISPER_DEVICE,
                    compute_type=settings.WHISPER_COMPUTE_TYPE,
                )
        return self._model_cache[key], settings.WHISPER_MODEL_SIZE

    def transcribe(self, audio_path: Path, language_mode: str) -> TranscriptionResult:
        model, model_size = self._get_model()
        lang, prompt = _prompt_for_mode(language_mode)

        segments_iter, _info = model.transcribe(
            str(audio_path),
            language=lang,
            task="transcribe",
            initial_prompt=prompt,
            word_timestamps=True,
            vad_filter=True,
        )

        words: List[WordTiming] = []
        raw_parts: List[str] = []
        at_sentence_start = True

        def _process_token(tok: str) -> str:
            nonlocal at_sentence_start
            tok = unicodedata.normalize("NFC", tok.strip())
            if language_mode == "hinglish":
                tok = transliterate_devanagari_word(tok)
                if at_sentence_start and tok and tok[0].islower():
                    tok = tok[0].upper() + tok[1:]
                at_sentence_start = tok.endswith((".", "!", "?"))
            return tok

        for seg in segments_iter:
            seg_text = unicodedata.normalize("NFC", (seg.text or "").strip())
            if seg_text:
                raw_parts.append(seg_text)
            if seg.words:
                for w in seg.words:
                    token = _process_token(w.word or "")
                    if not token:
                        continue
                    start_ms = max(0, int(round(w.start * 1000)))
                    end_ms = max(start_ms + 40, int(round(w.end * 1000)))
                    words.append(
                        WordTiming(
                            text=token,
                            start_ms=start_ms,
                            end_ms=end_ms,
                            confidence=round(float(w.probability), 3) if getattr(w, "probability", None) is not None else None,
                        )
                    )
            elif seg_text:
                tokens = seg_text.split()
                s_ms = max(0, int(round(seg.start * 1000)))
                e_ms = max(s_ms + 200, int(round(seg.end * 1000)))
                step = max(40, (e_ms - s_ms) // max(1, len(tokens)))
                for idx, tok in enumerate(tokens):
                    token = _process_token(tok)
                    if not token:
                        continue
                    words.append(
                        WordTiming(
                            text=token,
                            start_ms=s_ms + idx * step,
                            end_ms=min(e_ms, s_ms + (idx + 1) * step),
                            confidence=None,
                        )
                    )

        raw_text = " ".join(raw_parts).strip()
        if language_mode == "hinglish":
            raw_text = normalize_hinglish_text(raw_text)

        return TranscriptionResult(
            provider=self.name,
            model_name=f"faster-whisper-{model_size}",
            language_mode=language_mode,
            raw_text=raw_text,
            words=words,
            is_mock=False,
        )


class OpenAICompatibleASRProvider(BaseASRProvider):
    """Adapter for OpenAI Whisper or Groq Whisper APIs with word-level timestamps."""

    def __init__(self, provider_name: str, api_url: str, api_key: str, model_name: str) -> None:
        self.name = provider_name
        self.api_url = api_url
        self.api_key = api_key
        self.model_name = model_name

    def transcribe(self, audio_path: Path, language_mode: str) -> TranscriptionResult:
        if not self.api_key:
            raise RuntimeError(f"{self.name} API key is not configured")

        lang, prompt = _prompt_for_mode(language_mode)

        with audio_path.open("rb") as f:
            resp = httpx.post(
                self.api_url,
                headers={"Authorization": f"Bearer {self.api_key}"},
                data={
                    "model": self.model_name,
                    "language": lang,
                    "prompt": prompt,
                    "response_format": "verbose_json",
                    "timestamp_granularities[]": "word",
                },
                files={"file": (audio_path.name, f, "audio/wav")},
                timeout=180.0,
            )
        if resp.status_code >= 400:
            raise RuntimeError(f"{self.name} ASR HTTP {resp.status_code}: {resp.text[:300]}")

        payload = resp.json()
        raw_text = unicodedata.normalize("NFC", (payload.get("text") or "").strip())
        words: List[WordTiming] = []
        at_sentence_start = True
        for w in payload.get("words") or []:
            tok = unicodedata.normalize("NFC", (w.get("word") or "").strip())
            if not tok:
                continue
            if language_mode == "hinglish":
                tok = transliterate_devanagari_word(tok)
                if at_sentence_start and tok and tok[0].islower():
                    tok = tok[0].upper() + tok[1:]
                at_sentence_start = tok.endswith((".", "!", "?"))
            s_ms = max(0, int(round(float(w.get("start", 0)) * 1000)))
            e_ms = max(s_ms + 40, int(round(float(w.get("end", 0)) * 1000)))
            words.append(WordTiming(text=tok, start_ms=s_ms, end_ms=e_ms))

        if language_mode == "hinglish":
            raw_text = normalize_hinglish_text(raw_text)

        return TranscriptionResult(
            provider=self.name,
            model_name=self.model_name,
            language_mode=language_mode,
            raw_text=raw_text,
            words=words,
            is_mock=False,
        )


class CustomHTTPASRProvider(BaseASRProvider):
    """Pluggable HTTP adapter for evaluating Tara, Maya Transcribe, ZRT ASR, MAI Transcribe, or Sarvam."""

    def __init__(self, provider_name: str, endpoint: str, api_key: str) -> None:
        self.name = provider_name
        self.endpoint = endpoint
        self.api_key = api_key

    def transcribe(self, audio_path: Path, language_mode: str) -> TranscriptionResult:
        if not self.endpoint:
            raise RuntimeError(f"Endpoint for provider '{self.name}' is not configured")
        headers = {"Authorization": f"Bearer {self.api_key}"} if self.api_key else {}
        with audio_path.open("rb") as f:
            resp = httpx.post(
                self.endpoint,
                headers=headers,
                data={"language_mode": language_mode, "provider": self.name},
                files={"audio": (audio_path.name, f, "audio/wav")},
                timeout=180.0,
            )
        if resp.status_code >= 400:
            raise RuntimeError(f"{self.name} ASR HTTP {resp.status_code}: {resp.text[:300]}")

        data = resp.json()
        raw_text = unicodedata.normalize("NFC", (data.get("text") or "").strip())
        words = [
            WordTiming(
                text=transliterate_devanagari_word(w["text"]) if language_mode == "hinglish" else unicodedata.normalize("NFC", w["text"]),
                start_ms=int(w["start_ms"]),
                end_ms=int(w["end_ms"]),
                confidence=w.get("confidence"),
            )
            for w in data.get("words", [])
            if w.get("text")
        ]
        if language_mode == "hinglish":
            raw_text = normalize_hinglish_text(raw_text)
        return TranscriptionResult(
            provider=self.name,
            model_name=data.get("model", self.name),
            language_mode=language_mode,
            raw_text=raw_text,
            words=words,
            is_mock=False,
        )


def get_asr_provider(provider_override: Optional[str] = None) -> BaseASRProvider:
    settings = get_settings()
    name = (provider_override or settings.ASR_PROVIDER or "faster_whisper").lower()
    if name == "openai":
        return OpenAICompatibleASRProvider(
            "openai",
            "https://api.openai.com/v1/audio/transcriptions",
            settings.OPENAI_API_KEY,
            "whisper-1",
        )
    if name == "groq":
        return OpenAICompatibleASRProvider(
            "groq",
            "https://api.groq.com/openai/v1/audio/transcriptions",
            settings.GROQ_API_KEY,
            "whisper-large-v3-turbo",
        )
    if name in ("tara", "maya", "zrt", "mai", "sarvam", "custom"):
        return CustomHTTPASRProvider(name, settings.CUSTOM_ASR_ENDPOINT, settings.CUSTOM_ASR_API_KEY)
    return FasterWhisperProvider()


def segment_words(
    words: List[WordTiming],
    segmentation_config: Optional[Dict[str, Any]] = None,
) -> List[Dict[str, Any]]:
    """Group word timings into natural caption segments without awkward mid-phrase splits."""
    cfg = segmentation_config or {}
    max_words = int(cfg.get("words_per_caption", 6))
    max_duration_ms = int(cfg.get("max_duration_ms", 2800))
    mode = cfg.get("mode", "phrase")

    if not words:
        return []

    segments: List[Dict[str, Any]] = []
    bucket: List[WordTiming] = []

    def flush_bucket() -> None:
        if not bucket:
            return
        seg_idx = len(segments)
        segments.append(
            {
                "segment_index": seg_idx,
                "text": " ".join(w.text for w in bucket),
                "start_ms": bucket[0].start_ms,
                "end_ms": max(bucket[-1].end_ms, bucket[0].start_ms + 120),
                "words": [
                    {
                        "word_index": idx,
                        "text": w.text,
                        "start_ms": w.start_ms,
                        "end_ms": w.end_ms,
                        "confidence": w.confidence,
                    }
                    for idx, w in enumerate(bucket)
                ],
            }
        )
        bucket.clear()

    sentence_end_re = re.compile(r"[.!?।]$")
    clause_end_re = re.compile(r"[,;:]$")

    for w in words:
        if bucket:
            prev = bucket[-1]
            pause_ms = w.start_ms - prev.end_ms
            projected_dur = w.end_ms - bucket[0].start_ms
            reached_word_cap = len(bucket) >= max_words
            reached_dur_cap = projected_dur > max_duration_ms and len(bucket) >= 2
            natural_pause = mode == "phrase" and pause_ms > 380 and len(bucket) >= 2

            if reached_word_cap or reached_dur_cap or natural_pause:
                flush_bucket()

        bucket.append(w)

        if sentence_end_re.search(w.text):
            flush_bucket()
        elif mode == "phrase" and clause_end_re.search(w.text) and len(bucket) >= max(2, max_words // 2):
            flush_bucket()

    flush_bucket()
    return segments


def _ms_to_srt_time(ms: int) -> str:
    ms = max(0, int(ms))
    millis = ms % 1000
    total_s = ms // 1000
    s = total_s % 60
    total_m = total_s // 60
    m = total_m % 60
    h = total_m // 60
    return f"{h:02d}:{m:02d}:{s:02d},{millis:03d}"


def _ms_to_vtt_time(ms: int) -> str:
    ms = max(0, int(ms))
    millis = ms % 1000
    total_s = ms // 1000
    s = total_s % 60
    total_m = total_s // 60
    m = total_m % 60
    h = total_m // 60
    return f"{h:02d}:{m:02d}:{s:02d}.{millis:03d}"


def generate_srt(segments: List[Dict[str, Any]]) -> str:
    blocks: List[str] = []
    for idx, seg in enumerate(segments, start=1):
        start = _ms_to_srt_time(int(seg["start_ms"]))
        end = _ms_to_srt_time(int(seg["end_ms"]))
        text = str(seg.get("text", "")).strip()
        if text:
            blocks.append(f"{idx}\n{start} --> {end}\n{text}")
    return "\n\n".join(blocks) + ("\n" if blocks else "")


def generate_vtt(segments: List[Dict[str, Any]]) -> str:
    blocks: List[str] = ["WEBVTT"]
    for idx, seg in enumerate(segments, start=1):
        start = _ms_to_vtt_time(int(seg["start_ms"]))
        end = _ms_to_vtt_time(int(seg["end_ms"]))
        text = str(seg.get("text", "")).strip()
        if text:
            blocks.append(f"{idx}\n{start} --> {end}\n{text}")
    return "\n\n".join(blocks) + ("\n" if len(blocks) > 1 else "")
