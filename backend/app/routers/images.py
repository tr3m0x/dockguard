# pyrefly: ignore [missing-import]
from fastapi import APIRouter, HTTPException, status, Query
from app.schemas.image import (
    ImageListResponse, ImageSearchResponse, ImagePullRequest, ImagePullResponse,
    ImageRemoveResponse, BatchImageRemoveRequest, BatchImageRemoveResponse
)
from app.services.docker_service import DockerService, DockerDaemonUnavailableException

router = APIRouter(prefix="/images", tags=["Images"])


@router.get("", response_model=ImageListResponse)
def list_images():
    """
    Retrieve a list of all local Docker images with formatted sizes and creation dates.
    """
    try:
        return DockerService.get_images()
    except DockerDaemonUnavailableException as e:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"error": "DockerDaemonOffline", "message": e.message}
        )


@router.get("/search", response_model=ImageSearchResponse)
def search_images(q: str = Query(..., min_length=1, description="Search term for Docker Hub repository auto-suggestions")):
    """
    Search Docker Hub repositories with 5-minute TTL caching for search suggestions.
    """
    try:
        return DockerService.search_images(query=q)
    except DockerDaemonUnavailableException as e:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"error": "DockerDaemonOffline", "message": e.message}
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={"error": "ImageSearchFailed", "message": str(e)}
        )


@router.post("/pull", response_model=ImagePullResponse)
def pull_image(payload: ImagePullRequest):
    """
    Pull a Docker image layer by repository and tag from Docker Hub registry.
    """
    try:
        return DockerService.pull_image(image_name=payload.image)
    except DockerDaemonUnavailableException as e:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"error": "DockerDaemonOffline", "message": e.message}
        )
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"error": "InvalidImageName", "message": str(e)}
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={"error": "ImagePullFailed", "message": str(e)}
        )


@router.delete("/{image_id}", response_model=ImageRemoveResponse)
def remove_image(image_id: str, force: bool = False):
    """Remove a local Docker image. Fails if image is in use by a container unless force=True."""
    try:
        return DockerService.remove_image(image_id, force=force)
    except DockerDaemonUnavailableException as e:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"error": "DockerDaemonOffline", "message": e.message}
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={"error": "ImageRemoveFailed", "message": str(e)}
        )


@router.post("/batch/remove", response_model=BatchImageRemoveResponse)
def batch_remove_images(payload: BatchImageRemoveRequest):
    """Remove multiple images in batch. Returns per-image success/failure details."""
    try:
        return DockerService.batch_remove_images(payload.image_ids, force=payload.force)
    except DockerDaemonUnavailableException as e:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"error": "DockerDaemonOffline", "message": e.message}
        )

