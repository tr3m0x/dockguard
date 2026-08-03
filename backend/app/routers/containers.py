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
        pass
    except Exception:
        pass


import json

@router.websocket("/{container_id}/ws/terminal")
async def websocket_container_terminal(websocket: WebSocket, container_id: str, cols: int = 80, rows: int = 24):
    """
    Bidirectional WebSocket endpoint for interactive container shell TTY terminal session.
    Supported message formats from client:
    - Raw text string: Stdin input to container shell
    - JSON object: {"type": "resize", "cols": 100, "rows": 30} or {"type": "input", "data": "ls\n"}
    """
    await websocket.accept()

    try:
        exec_id, dock_socket, active_shell = await asyncio.to_thread(
            DockerService.create_container_exec, container_id, cols, rows
        )
    except Exception as e:
        await websocket.send_json({
            "type": "error",
            "message": str(e)
        })
        await websocket.close()
        return

    # Notify browser of successful shell attachment
    await websocket.send_json({
        "type": "connected",
        "shell": active_shell,
        "exec_id": exec_id
    })

    raw_sock = getattr(dock_socket, "_sock", dock_socket)

    async def read_from_docker():
        """Reads stdout/stderr from container PTY socket and sends to browser WebSocket."""
        loop = asyncio.get_event_loop()
        try:
            while True:
                data = await loop.run_in_executor(None, raw_sock.recv, 4096)
                if not data:
                    break
                await websocket.send_text(data.decode("utf-8", errors="replace"))
        except Exception:
            pass

    async def read_from_ws():
        """Receives stdin input or resize commands from browser WebSocket and forwards to Docker."""
        loop = asyncio.get_event_loop()
        try:
            while True:
                msg = await websocket.receive_text()
                if not msg:
                    continue

                if msg.startswith("{") and msg.endswith("}"):
                    try:
                        payload = json.loads(msg)
                        msg_type = payload.get("type")
                        if msg_type == "resize":
                            c = payload.get("cols", 80)
                            r = payload.get("rows", 24)
                            await loop.run_in_executor(None, DockerService.resize_container_exec, exec_id, c, r)
                            continue
                        elif msg_type == "input":
                            input_data = payload.get("data", "")
                            if input_data:
                                await loop.run_in_executor(None, raw_sock.sendall, input_data.encode("utf-8"))
                            continue
                    except json.JSONDecodeError:
                        pass

                await loop.run_in_executor(None, raw_sock.sendall, msg.encode("utf-8"))
        except Exception:
            pass

    docker_task = asyncio.create_task(read_from_docker())
    ws_task = asyncio.create_task(read_from_ws())

    done, pending = await asyncio.wait(
        [docker_task, ws_task],
        return_when=asyncio.FIRST_COMPLETED
    )

    for task in pending:
        task.cancel()

    try:
        raw_sock.close()
    except Exception:
        pass


@router.websocket("/{container_id}/ws/logs")
async def websocket_container_logs(
    websocket: WebSocket,
    container_id: str,
    tail: int = 500,
    follow: bool = True
):
    await websocket.accept()

    import threading
    from datetime import datetime

    queue = asyncio.Queue(maxsize=150)
    loop = asyncio.get_event_loop()

    def log_reader():
        try:
            for stream_type, payload in DockerService.stream_container_logs(container_id, tail, follow):
                msg_text = payload.decode("utf-8", errors="replace")
                asyncio.run_coroutine_threadsafe(queue.put((stream_type, msg_text)), loop)
        except Exception as e:
            asyncio.run_coroutine_threadsafe(queue.put(("error", str(e))), loop)
        finally:
            asyncio.run_coroutine_threadsafe(queue.put((None, None)), loop)

    thread = threading.Thread(target=log_reader, daemon=True)
    thread.start()

    try:
        while True:
            stream_type, msg = await queue.get()
            if stream_type is None:
                break
            if stream_type == "error":
                await websocket.send_json({"error": "LogsStreamError", "message": msg})
                break

            await websocket.send_json({
                "stream": stream_type,
                "message": msg,
                "timestamp": datetime.utcnow().isoformat() + "Z"
            })
    except WebSocketDisconnect:
        pass
    except Exception:
        pass


