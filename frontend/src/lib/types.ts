export type LanguageMode = "english" | "hindi" | "hinglish";
export type AspectRatio = "9:16" | "16:9" | "1:1" | "4:5";
export type ThemePreference = "system" | "light" | "dark";

export interface User {
  id: string;
  email: string;
  full_name: string;
  role: "user" | "admin";
  theme_preference: ThemePreference;
  is_active: boolean;
  created_at: string;
}

export interface CaptionStyleConfig {
  typography: {
    font_family: string;
    font_size: number;
    font_weight: number;
    italic: boolean;
    uppercase: boolean;
    letter_spacing: number;
    line_height: number;
    text_align: "left" | "center" | "right";
    max_width_pct: number;
  };
  colors: {
    text_color: string;
    highlight_color: string;
    background_enabled: boolean;
    background_color: string;
    background_opacity: number;
    background_radius: number;
    background_padding_x: number;
    background_padding_y: number;
    outline_enabled: boolean;
    outline_color: string;
    outline_width: number;
    shadow_enabled: boolean;
    shadow_color: string;
    shadow_blur: number;
  };
  position: {
    preset: "top" | "center" | "bottom" | "custom";
    offset_y_pct: number;
    safe_zone_guides: boolean;
  };
  animation: {
    style:
      | "karaoke_highlight"
      | "word_pop"
      | "bounce"
      | "fade_in"
      | "typewriter"
      | "slide_up"
      | "scale_in"
      | "word_highlight"
      | "pop_in"
      | "smooth_reveal";
    word_highlight_enabled: boolean;
    active_word_scale: number;
    duration_ms: number;
  };
  segmentation?: SegmentationConfig;
}

export interface SegmentationConfig {
  max_words_per_line: number;
  max_lines: number;
  words_per_caption: number;
  max_duration_ms: number;
  mode: "phrase" | "sentence" | "word_count";
}

export interface WordItem {
  id?: string;
  word_index: number;
  text: string;
  start_ms: number;
  end_ms: number;
  confidence?: number | null;
}

export interface SegmentItem {
  id?: string;
  segment_index: number;
  text: string;
  start_ms: number;
  end_ms: number;
  words: WordItem[];
}

export interface ProjectSummary {
  id: string;
  name: string;
  language_mode: LanguageMode;
  aspect_ratio: AspectRatio;
  status: string;
  active_template_slug?: string | null;
  created_at: string;
  updated_at: string;
  original_filename?: string | null;
  duration_seconds: number;
  thumbnail_url?: string | null;
}

export interface ProjectDetail extends ProjectSummary {
  style_config: CaptionStyleConfig;
  segmentation_config: SegmentationConfig;
  video?: {
    id: string;
    project_id: string;
    original_filename: string;
    mime_type: string;
    file_size_bytes: number;
    duration_seconds: number;
    width: number;
    height: number;
    fps: number;
    status: string;
    video_url?: string | null;
    thumbnail_url?: string | null;
  } | null;
  transcript?: {
    id: string;
    provider: string;
    model_name: string;
    is_mock: boolean;
    language_mode: string;
    raw_text: string;
    status: string;
    error_message?: string | null;
  } | null;
  segments: SegmentItem[];
  active_jobs: Array<{
    id: string;
    job_type: string;
    status: string;
    progress: number;
    error_message?: string | null;
    created_at: string;
  }>;
}

export interface CaptionTemplateItem {
  id: string;
  slug: string;
  name: string;
  category: "Clean" | "Creator" | "Podcast" | "Cinematic" | "Dynamic";
  description: string;
  config: CaptionStyleConfig;
  is_system: boolean;
}

export interface PlanConfig {
  code: string;
  name: string;
  price_inr: number;
  monthly_credits: number;
  max_duration_seconds: number;
  max_resolution: string;
  max_file_size_mb: number;
  allow_4k: boolean;
  is_active: boolean;
}

export interface ExportItem {
  id: string;
  project_id: string;
  project_name: string;
  render_job_id?: string | null;
  format: "mp4" | "srt" | "vtt";
  resolution: string;
  aspect_ratio: string;
  file_size_bytes: number;
  duration_seconds: number;
  credits_charged: number;
  status: string;
  progress: number;
  error_message?: string | null;
  download_url?: string | null;
  created_at: string;
  expires_at?: string | null;
}
