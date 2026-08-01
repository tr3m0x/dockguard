from typing import Optional, List
# pyrefly: ignore [missing-import]
from pydantic import BaseModel, Field


class ImageSchema(BaseModel):
    id: str = Field(..., description="Full image ID string")
    short_id: str = Field(..., description="Truncated image ID")
    repository: str = Field(..., description="Repository name (e.g. 'nginx' or '<none>')")
    tag: str = Field(..., description="Image tag (e.g. 'latest' or '<none>')")
    tags: List[str] = Field(default_factory=list, description="All repo tags for this image")
    size_bytes: int = Field(..., description="Image size in bytes")
    size_mb: float = Field(..., description="Image size in Megabytes")
    size_formatted: str = Field(..., description="Human readable size string (e.g., '124.50 MB', '1.20 GB')")
    created: Optional[str] = Field(None, description="Created timestamp ISO format")


class ImageListResponse(BaseModel):
    count: int
    total_size_formatted: str
    images: List[ImageSchema]


class ImageSearchItem(BaseModel):
    name: str = Field(..., description="Docker Hub repository name (e.g., 'nginx')")
    description: Optional[str] = Field(None, description="Repository description")
    is_official: bool = Field(False, description="Whether this is an official Docker image")
    is_automated: bool = Field(False, description="Whether automated builds are configured")
    star_count: int = Field(0, description="Docker Hub star count")


class ImageSearchResponse(BaseModel):
    query: str
    results: List[ImageSearchItem]


class ImagePullRequest(BaseModel):
    image: str = Field(..., description="Full image name with optional tag, e.g., 'nginx:latest' or 'ubuntu:22.04'")


class ImagePullResponse(BaseModel):
    status: str = "success"
    image: str
    id: Optional[str] = None
    message: str


class ImageRemoveResponse(BaseModel):
    status: str = Field(..., description="'success' or 'error'")
    id: str = Field(..., description="Image ID that was acted upon")
    message: str


class FailedImageAction(BaseModel):
    id: str
    error: str


class BatchImageRemoveRequest(BaseModel):
    image_ids: List[str] = Field(..., min_length=1, description="List of image IDs to remove")
    force: bool = Field(False, description="Force removal even if image is tagged in multiple repos")


class BatchImageRemoveResponse(BaseModel):
    total: int
    successful: List[str]
    failed: List[FailedImageAction]


