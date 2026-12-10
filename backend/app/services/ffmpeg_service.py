import json
import re
import subprocess
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Tuple


ASPECT_DIMENSIONS: Dict[str, Dict[str, Tuple[int, int]]] = {
    "9:16": {"720p": (720, 1280), "1080p": (1080, 1920), "4k": (2160, 3840)},
    "16:9": {"720p": (1280, 720), "1080p": (1920, 1080), "4k": (3840, 2160)},
    "1:1": {"720p": (720, 720), "1080p": (1080, 1080), "4k": (2160, 2160)},
    "4:5": {"720p": (720, 900), "1080p": (1080, 1350), "4k": (2160, 2700)},
}


def get_target_dimensions(aspect_ratio: str, resolution: str) -> Tuple[int, int]:
    ratio_map = ASPECT_DIMENSIONS.get(aspect_ratio, ASPECT_DIMENSIONS["9:16"])
    return ratio_map.get(resolution, ratio_map["1080p"])


def _parse_fps(fps_str: str) -> float:
    if not fps_str or fps_str == "0/0":
        return 30.0
    if "/" in fps_str:
        num, den = fps_str.split("/", 1)
        try:
            d = float(den)
            return round(float(num) / d, 2) if d > 0 else 30.0
        except ValueError:
            return 30.0
    try:
        return round(float(fps_str), 2)
    except ValueError:
        return 30.0


def probe_video(video_path: Path) -> Dict[str, Any]:
    cmd = [
        "ffprobe",
        "-v",
        "quiet",
        "-print_format",
        "json",
        "-show_format",
        "-show_streams",
        str(video_path),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
    if proc.returncode != 0:
        raise RuntimeError(f"ffprobe failed: {proc.stderr.strip()}")
    data = json.loads(proc.stdout or "{}")
    fmt = data.get("format", {})
    streams = data.get("streams", [])
    v_stream = next((s for s in streams if s.get("codec_type") == "video"), None)
    a_stream = next((s for s in streams if s.get("codec_type") == "audio"), None)
    if not v_stream:
        raise RuntimeError("No valid video stream found in uploaded file")

    duration = float(fmt.get("duration") or v_stream.get("duration") or 0.0)
    return {
        "duration_seconds": round(duration, 3),
        "width": int(v_stream.get("width") or 0),
        "height": int(v_stream.get("height") or 0),
        "fps": _parse_fps(v_stream.get("avg_frame_rate") or v_stream.get("r_frame_rate") or "30/1"),
        "has_audio": a_stream is not None,
    }


def generate_thumbnail(video_path: Path, output_jpg: Path, duration_seconds: float = 0.0) -> Path:
    output_jpg.parent.mkdir(parents=True, exist_ok=True)
    seek_sec = min(1.0, max(0.0, duration_seconds * 0.2)) if duration_seconds > 0 else 0.0
    cmd = [
        "ffmpeg",
        "-y",
        "-ss",
        f"{seek_sec:.2f}",
        "-i",
        str(video_path),
        "-vframes",
        "1",
        "-q:v",
        "3",
        "-vf",
        "scale=640:-2",
        str(output_jpg),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
    if proc.returncode != 0 or not output_jpg.exists():
        raise RuntimeError(f"Thumbnail generation failed: {proc.stderr.strip()}")
    return output_jpg


def extract_audio_wav(video_path: Path, output_wav: Path) -> Path:
    output_wav.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        "ffmpeg",
        "-y",
        "-i",
        str(video_path),
        "-vn",
        "-acodec",
        "pcm_s16le",
        "-ar",
        "16000",
        "-ac",
        "1",
        str(output_wav),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
    if proc.returncode != 0 or not output_wav.exists():
        raise RuntimeError(f"Audio extraction failed: {proc.stderr.strip()}")
    return output_wav


def _hex_to_ass(hex_color: str, opacity: float = 1.0) -> str:
    c = (hex_color or "#FFFFFF").strip().lstrip("#")
    if len(c) == 3:
        c = "".join(ch * 2 for ch in c)
    if len(c) != 6:
        c = "FFFFFF"
    r, g, b = c[0:2], c[2:4], c[4:6]
    alpha = max(0, min(255, round((1.0 - max(0.0, min(1.0, opacity))) * 255)))
    return f"&H{alpha:02X}{b.upper()}{g.upper()}{r.upper()}"


def _ms_to_ass_time(ms: int) -> str:
    ms = max(0, int(ms))
    total_cs = ms // 10
    cs = total_cs % 100
    total_s = total_cs // 100
    s = total_s % 60
    total_m = total_s // 60
    m = total_m % 60
    h = total_m // 60
    return f"{h}:{m:02d}:{s:02d}.{cs:02d}"


def _escape_ass_text(text: str) -> str:
    return text.replace("\\", "\\\\").replace("{", "\\{").replace("}", "\\}")


def _wrap_segment_lines(words: List[Dict[str, Any]], max_words_per_line: int, uppercase: bool) -> List[List[Dict[str, Any]]]:
    if not words:
        return []
    lines: List[List[Dict[str, Any]]] = []
    cur: List[Dict[str, Any]] = []
    for w in words:
        w_copy = dict(w)
        if uppercase:
            w_copy["text"] = str(w_copy["text"]).upper()
        cur.append(w_copy)
        if len(cur) >= max(1, max_words_per_line):
            lines.append(cur)
            cur = []
    if cur:
        lines.append(cur)
    return lines


def _contains_devanagari(segments: List[Dict[str, Any]]) -> bool:
    for seg in segments:
        if re.search(r"[\u0900-\u097F]", str(seg.get("text", ""))):
            return True
    return False


def _resolve_ass_font(requested_font: str, segments: List[Dict[str, Any]]) -> str:
    if _contains_devanagari(segments):
        # Ensure Devanagari-capable font so Linux/Docker libass never falls back to tofu boxes
        import sys
        if requested_font in ("Noto Sans Devanagari", "Nirmala UI", "Mangal"):
            return requested_font
        return "Nirmala UI" if sys.platform == "win32" else "Noto Sans Devanagari"
    return requested_font


def build_ass_subtitles(
    segments: List[Dict[str, Any]],
    style_config: Dict[str, Any],
    target_width: int,
    target_height: int,
) -> str:
    typo = style_config.get("typography", {})
    colors = style_config.get("colors", {})
    pos = style_config.get("position", {})
    anim = style_config.get("animation", {})
    seg_cfg = style_config.get("segmentation", {})

    font_family = _resolve_ass_font(typo.get("font_family", "Inter"), segments)
    base_font_size = int(typo.get("font_size", 44))
    scale_factor = min(target_width, target_height) / 1080.0
    font_size = max(18, round(base_font_size * scale_factor * 1.18))
    bold = -1 if int(typo.get("font_weight", 700)) >= 600 else 0
    italic = -1 if typo.get("italic", False) else 0
    uppercase = bool(typo.get("uppercase", False))
    letter_spacing = float(typo.get("letter_spacing", 0.0))

    text_color = colors.get("text_color", "#FFFFFF")
    highlight_color = colors.get("highlight_color", "#FACC15")
    bg_enabled = bool(colors.get("background_enabled", False))
    bg_color = colors.get("background_color", "#0A0A0A")
    bg_opacity = float(colors.get("background_opacity", 0.72))
    outline_enabled = bool(colors.get("outline_enabled", True))
    outline_color = colors.get("outline_color", "#000000")
    outline_width = int(colors.get("outline_width", 3)) if outline_enabled else 0
    shadow_enabled = bool(colors.get("shadow_enabled", True))
    shadow_depth = 2 if shadow_enabled else 0

    primary_ass = _hex_to_ass(text_color, 1.0)
    secondary_ass = _hex_to_ass(highlight_color, 1.0)
    outline_ass = _hex_to_ass(bg_color if bg_enabled else outline_color, bg_opacity if bg_enabled else 1.0)
    back_ass = _hex_to_ass(colors.get("shadow_color", "#000000"), 0.65)
    border_style = 3 if bg_enabled else 1
    scaled_outline = max(8, round(int(colors.get("background_padding_y", 8)) * scale_factor)) if bg_enabled else round(outline_width * scale_factor)

    align_map = {"left": 1, "center": 2, "right": 3}
    horiz_align = align_map.get(typo.get("text_align", "center"), 2)
    preset = pos.get("preset", "bottom")
    offset_y_pct = int(pos.get("offset_y_pct", 82 if preset == "bottom" else (50 if preset == "center" else 16)))
    y_px = round((max(8, min(92, offset_y_pct)) / 100.0) * target_height)
    x_px = target_width // 2 if horiz_align == 2 else (round(target_width * 0.1) if horiz_align == 1 else round(target_width * 0.9))

    # Vertical anchor: center-aligned around y_px using alignment +3 (middle row: 4,5,6)
    ass_alignment = horiz_align + 3
    margin_lr = max(24, round(target_width * (100 - int(typo.get("max_width_pct", 86))) / 200.0))

    header = f"""[Script Info]
Title: MonoCaption Studio Export
ScriptType: v4.00+
PlayResX: {target_width}
PlayResY: {target_height}
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,{font_family},{font_size},{primary_ass},{secondary_ass},{outline_ass},{back_ass},{bold},{italic},0,0,100,100,{letter_spacing:.1f},0,{border_style},{scaled_outline},{shadow_depth},{ass_alignment},{margin_lr},{margin_lr},40,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""

    anim_style = anim.get("style", "karaoke_highlight")
    word_hl = bool(anim.get("word_highlight_enabled", True))
    max_words_per_line = int(seg_cfg.get("max_words_per_line", 4))
    hl_bgr = _hex_to_ass(highlight_color, 1.0)[:8]  # &HAABBGGRR -> &H00BBGGRR
    hl_c_tag = "&H" + _hex_to_ass(highlight_color, 1.0)[4:] + "&"
    base_c_tag = "&H" + _hex_to_ass(text_color, 1.0)[4:] + "&"

    events: List[str] = []
    for seg in segments:
        start_ms = int(seg.get("start_ms", 0))
        end_ms = max(start_ms + 200, int(seg.get("end_ms", start_ms + 1000)))
        words = seg.get("words") or []
        if not words:
            raw_words = str(seg.get("text", "")).split()
            step = max(100, (end_ms - start_ms) // max(1, len(raw_words)))
            words = [
                {
                    "text": w,
                    "start_ms": start_ms + idx * step,
                    "end_ms": min(end_ms, start_ms + (idx + 1) * step),
                }
                for idx, w in enumerate(raw_words)
            ]

        lines = _wrap_segment_lines(words, max_words_per_line, uppercase)
        if not lines:
            continue

        anim_prefix = f"\\pos({x_px},{y_px})"
        if anim_style == "fade_in":
            anim_prefix += "\\fad(160,100)"
        elif anim_style == "smooth_reveal":
            anim_prefix += "\\fad(220,120)\\fscx95\\fscy95\\t(0,180,\\fscx100\\fscy100)"
        elif anim_style == "scale_in":
            anim_prefix += "\\fscx78\\fscy78\\t(0,160,\\fscx100\\fscy100)"
        elif anim_style == "pop_in":
            anim_prefix += "\\fscx70\\fscy70\\t(0,110,\\fscx108\\fscy108)\\t(110,180,\\fscx100\\fscy100)"
        elif anim_style == "slide_up":
            anim_prefix = f"\\move({x_px},{y_px + 26},{x_px},{y_px},0,180)\\fad(120,80)"
        elif anim_style == "bounce":
            anim_prefix += "\\fscx85\\fscy85\\t(0,100,\\fscx112\\fscy112)\\t(100,200,\\fscx100\\fscy100)"

        rendered_lines: List[str] = []
        for line in lines:
            rendered_words: List[str] = []
            for w in line:
                w_text = _escape_ass_text(str(w.get("text", "")))
                w_start_rel = max(0, int(w.get("start_ms", start_ms)) - start_ms)
                w_end_rel = max(w_start_rel + 80, int(w.get("end_ms", start_ms + 200)) - start_ms)
                if anim_style == "typewriter":
                    rendered_words.append(
                        f"{{\\alpha&HFF&\\t({w_start_rel},{w_start_rel + 40},\\alpha&H00&)}}{w_text}"
                    )
                elif word_hl and anim_style in ("karaoke_highlight", "word_highlight", "word_pop", "bounce"):
                    scale_hi = round(float(anim.get("active_word_scale", 1.1)) * 100)
                    if anim_style in ("word_pop", "bounce"):
                        rendered_words.append(
                            f"{{\\c{base_c_tag}\\t({w_start_rel},{w_start_rel + 45},\\c{hl_c_tag}\\fscx{scale_hi}\\fscy{scale_hi})\\t({w_end_rel},{w_end_rel + 60},\\c{base_c_tag}\\fscx100\\fscy100)}}{w_text}"
                        )
                    else:
                        rendered_words.append(
                            f"{{\\c{base_c_tag}\\t({w_start_rel},{w_start_rel + 30},\\c{hl_c_tag})\\t({w_end_rel},{w_end_rel + 50},\\c{base_c_tag})}}{w_text}"
                        )
                else:
                    rendered_words.append(w_text)
            rendered_lines.append(" ".join(rendered_words))

        text_body = "\\N".join(rendered_lines)
        events.append(
            f"Dialogue: 0,{_ms_to_ass_time(start_ms)},{_ms_to_ass_time(end_ms)},Default,,0,0,0,,{{{anim_prefix}}}{text_body}"
        )

    return header + "\n".join(events) + "\n"


def _escape_ffmpeg_filter_path(path: Path) -> str:
    # Escape drive colon and backslashes for ffmpeg libass filter on Windows/POSIX
    s = path.resolve().as_posix()
    s = s.replace(":", "\\:")
    s = s.replace("'", "\\'")
    return s


def render_captioned_video(
    input_video: Path,
    ass_path: Path,
    output_mp4: Path,
    aspect_ratio: str,
    resolution: str,
    duration_seconds: float,
    on_progress: Optional[Callable[[int], None]] = None,
) -> Dict[str, Any]:
    output_mp4.parent.mkdir(parents=True, exist_ok=True)
    target_w, target_h = get_target_dimensions(aspect_ratio, resolution)
    escaped_ass = _escape_ffmpeg_filter_path(ass_path)

    vf_chain = (
        f"scale={target_w}:{target_h}:force_original_aspect_ratio=increase,"
        f"crop={target_w}:{target_h},"
        f"setsar=1,"
        f"ass='{escaped_ass}'"
    )

    cmd = [
        "ffmpeg",
        "-y",
        "-i",
        str(input_video),
        "-vf",
        vf_chain,
        "-c:v",
        "libx264",
        "-preset",
        "medium",
        "-crf",
        "20",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-b:a",
        "192k",
        "-movflags",
        "+faststart",
        "-progress",
        "pipe:1",
        "-nostats",
        str(output_mp4),
    ]

    stderr_log = output_mp4.parent / f"{output_mp4.stem}_ffmpeg.log"
    with stderr_log.open("w+", encoding="utf-8", errors="replace") as err_f:
        proc = subprocess.Popen(
            cmd,
            stdout=subprocess.PIPE,
            stderr=err_f,
            text=True,
            encoding="utf-8",
            errors="replace",
        )

        last_pct = 5
        if on_progress:
            on_progress(last_pct)

        assert proc.stdout is not None
        total_us = max(1.0, duration_seconds * 1_000_000.0)
        for line in proc.stdout:
            line = line.strip()
            if line.startswith("out_time_us="):
                try:
                    out_us = int(line.split("=", 1)[1])
                    pct = min(95, max(5, int((out_us / total_us) * 90) + 5))
                    if pct > last_pct and on_progress:
                        last_pct = pct
                        on_progress(pct)
                except ValueError:
                    pass

        ret = proc.wait()
        err_f.seek(0)
        stderr_out = err_f.read()

    if ret != 0 or not output_mp4.exists() or output_mp4.stat().st_size == 0:
        raise RuntimeError(f"FFmpeg render failed (code {ret}): {stderr_out[-600:]}")

    meta = probe_video(output_mp4)
    if on_progress:
        on_progress(100)
    return {
        "file_size_bytes": output_mp4.stat().st_size,
        "duration_seconds": meta["duration_seconds"],
        "width": meta["width"],
        "height": meta["height"],
    }
