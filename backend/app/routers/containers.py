import asyncio
# pyrefly: ignore [missing-import]
from fastapi import APIRouter, HTTPException, status, WebSocket, WebSocketDisconnect
from app.schemas.container import (
    ContainerListResponse, ContainerActionResponse,
    BatchContainerActionRequest, BatchContainerActionResponse,
    CreateContainerRequest, CreateContainerResponse, ContainerMetricsResponse
)
from app.services.docker_service import DockerService, DockerDaemonUnavailableException

router = APIRouter(prefix="/containers", tags=["Containers"])


@router.get("", response_model=ContainerListResponse)
def list_containers():
    """
    Retrieve a list of all Docker containers (running and stopped)
    with clean, serialized metadata.
    """
    try:
        return DockerService.get_containers()
    except DockerDaemonUnavailableException as e:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"error": "DockerDaemonOffline", "message": e.message}
        )


@router.post("/create", response_model=CreateContainerResponse, status_code=status.HTTP_201_CREATED)
def create_container(payload: CreateContainerRequest):
    """
    Create a new Docker container with specified configuration
    (ports, environment variables, restart policy, command, etc.)
    and optionally start it immediately.
    """
    try:
        return DockerService.create_container(payload)
    except DockerDaemonUnavailableException as e:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"error": "DockerDaemonOffline", "message": e.message}
        )
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"error": "InvalidContainerRequest", "message": str(e)}
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={"error": "ContainerCreationFailed", "message": str(e)}
        )


@router.post("/{container_id}/start", response_model=ContainerActionResponse)
def start_container(container_id: str):
    """Start a stopped Docker container by ID."""
    try:
        return DockerService.start_container(container_id)
    except DockerDaemonUnavailableException as e:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"error": "DockerDaemonOffline", "message": e.message}
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={"error": "ContainerStartFailed", "message": str(e)}
        )


@router.post("/{container_id}/stop", response_model=ContainerActionResponse)
def stop_container(container_id: str):
    """Stop a running Docker container by ID."""
    try:
        return DockerService.stop_container(container_id)
    except DockerDaemonUnavailableException as e:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"error": "DockerDaemonOffline", "message": e.message}
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={"error": "ContainerStopFailed", "message": str(e)}
        )


@router.post("/batch/start", response_model=BatchContainerActionResponse)
def batch_start_containers(payload: BatchContainerActionRequest):
    """Start multiple containers in batch. Returns per-container success/failure details."""
    try:
        return DockerService.batch_start_containers(payload.container_ids)
    except DockerDaemonUnavailableException as e:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"error": "DockerDaemonOffline", "message": e.message}
        )


@router.post("/batch/stop", response_model=BatchContainerActionResponse)
def batch_stop_containers(payload: BatchContainerActionRequest):
    """Stop multiple containers in batch. Returns per-container success/failure details."""
    try:
        return DockerService.batch_stop_containers(payload.container_ids)
    except DockerDaemonUnavailableException as e:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"error": "DockerDaemonOffline", "message": e.message}
        )


@router.delete("/{container_id}", response_model=ContainerActionResponse)
def remove_container(container_id: str, force: bool = False):
    """Remove a Docker container. Running containers will be rejected unless force=True."""
    try:
        return DockerService.remove_container(container_id, force=force)
    except DockerDaemonUnavailableException as e:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"error": "DockerDaemonOffline", "message": e.message}
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={"error": "ContainerRemoveFailed", "message": str(e)}
        )


@router.post("/batch/remove", response_model=BatchContainerActionResponse)
def batch_remove_containers(payload: BatchContainerActionRequest):
    """Remove multiple containers in batch. Running containers will fail unless force is used."""
    try:
        return DockerService.batch_remove_containers(payload.container_ids)
    except DockerDaemonUnavailableException as e:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"error": "DockerDaemonOffline", "message": e.message}
        )


@router.get("/{container_id}/stats", response_model=ContainerMetricsResponse)
def get_container_stats(container_id: str):
    """Fetch single snapshot of container live metrics."""
    try:
        metrics, _ = DockerService.get_container_stats(container_id)
        return metrics
    except DockerDaemonUnavailableException as e:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"error": "DockerDaemonOffline", "message": e.message}
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={"error": "ContainerStatsFailed", "message": str(e)}
        )


@router.websocket("/{container_id}/ws/stats")
async def websocket_container_stats(websocket: WebSocket, container_id: str):
    """
    WebSocket endpoint streaming live container metrics every 1 second.
    Pushes JSON data frame conforming to ContainerMetricsResponse.
    """
    await websocket.accept()
    prev_raw_stats = None

    try:
        while True:
            # Fetch stats via thread pool to avoid blocking the asyncio event loop
            try:
                metrics_res, raw_stats = await asyncio.to_thread(
                    DockerService.get_container_stats, container_id, prev_raw_stats
                )
                prev_raw_stats = raw_stats
                await websocket.send_json(metrics_res.model_dump())
            except Exception as exc:
                await websocket.send_json({
                    "error": "MetricsStreamError",
                    "message": str(exc),
                    "id": container_id
                })
                break

            await asyncio.sleep(1.0)
    except WebSocketDisconnect:
        # Client disconnected cleanly
        pass
    except Exception:
        pass

