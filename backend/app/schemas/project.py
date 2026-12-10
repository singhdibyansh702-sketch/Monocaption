from datetime import datetime
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field


LanguageMode = Literal["english", "hindi", "hinglish"]
AspectRatio = Literal["9:16", "16:9", "1:1", "4:5"]
TemplateCategory = Literal["Clean", "Creator", "Podcast", "Cinematic", "Dynamic"]
ExportFormat = Literal["mp4", "srt", "vtt"]
ExportResolution = Literal["720p", "1080p", "4k"]


class ProjectCreateRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=200)
    language_mode: LanguageMode = "hinglish"
    aspect_ratio: AspectRatio = "9:16"
    template_slug: Optional[str] = "creator-reels-karaoke"


class ProjectUpdateRequest(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=200)
    language_mode: Optional[LanguageMode] = None
    aspect_ratio: Optional[AspectRatio] = None
    active_template_slug: Optional[str] = None
    style_config: Optional[Dict[str, Any]] = None
    segmentation_config: Optional[Dict[str, Any]] = None


class WordItem(BaseModel):
    id: Optional[str] = None
    word_index: int
    text: str
    start_ms: int = Field(..., ge=0)
    end_ms: int = Field(..., ge=0)
    confidence: Optional[float] = None


class SegmentItem(BaseModel):
    id: Optional[str] = None
    segment_index: int
    text: str
    start_ms: int = Field(..., ge=0)
    end_ms: int = Field(..., ge=0)
    words: List[WordItem] = Field(default_factory=list)


class TranscriptUpdateRequest(BaseModel):
    segments: List[SegmentItem]


class ResegmentRequest(BaseModel):
    max_words_per_line: int = Field(default=4, ge=1, le=12)
    max_lines: int = Field(default=2, ge=1, le=4)
    words_per_caption: int = Field(default=6, ge=1, le=20)
    max_duration_ms: int = Field(default=2800, ge=500, le=10000)
    mode: Literal["phrase", "sentence", "word_count"] = "phrase"


class UserTemplateCreateRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    category: TemplateCategory = "Creator"
    config: Dict[str, Any]


class TranscribeTriggerRequest(BaseModel):
    language_mode: LanguageMode = "hinglish"
    provider: Optional[str] = None


class ExportCreateRequest(BaseModel):
    format: ExportFormat = "mp4"
    resolution: ExportResolution = "1080p"
    aspect_ratio: Optional[AspectRatio] = None
    idempotency_key: Optional[str] = None


class SignedUploadRequest(BaseModel):
    filename: str = Field(..., min_length=1, max_length=255)
    mime_type: str = Field(..., min_length=3, max_length=100)
    file_size_bytes: int = Field(..., gt=0)


class VideoResponse(BaseModel):
    id: str
    project_id: str
    original_filename: str
    mime_type: str
    file_size_bytes: int
    duration_seconds: float
    width: int
    height: int
    fps: float
    status: str
    video_url: Optional[str] = None
    thumbnail_url: Optional[str] = None
    created_at: datetime


class ProjectSummaryResponse(BaseModel):
    id: str
    name: str
    language_mode: str
    aspect_ratio: str
    status: str
    active_template_slug: Optional[str]
    created_at: datetime
    updated_at: datetime
    original_filename: Optional[str] = None
    duration_seconds: float = 0.0
    thumbnail_url: Optional[str] = None


class ProjectDetailResponse(ProjectSummaryResponse):
    style_config: Dict[str, Any]
    segmentation_config: Dict[str, Any]
    video: Optional[VideoResponse] = None
    transcript: Optional[Dict[str, Any]] = None
    segments: List[SegmentItem] = Field(default_factory=list)
    active_jobs: List[Dict[str, Any]] = Field(default_factory=list)
