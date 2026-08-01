from typing import Optional, Dict, Any
# pyrefly: ignore [missing-import]
from pydantic import BaseModel, Field


class SystemInfoResponse(BaseModel):
    docker_connected: bool
    docker_version: Optional[str] = None
    containers_total: int = 0
    containers_running: int = 0
    containers_stopped: int = 0
    images_count: int = 0
    total_image_size_formatted: str = "0 B"
    os_type: Optional[str] = None
    architecture: Optional[str] = None
    error: Optional[str] = None
