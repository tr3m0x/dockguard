# pyrefly: ignore [missing-import]
from fastapi import APIRouter
from app.schemas.system import SystemInfoResponse
from app.services.docker_service import DockerService

router = APIRouter(prefix="/system", tags=["System"])


@router.get("/info", response_model=SystemInfoResponse)
def system_info():
    """
    Check connection status with local Docker daemon and retrieve summary stats.
    """
    return DockerService.get_system_info()
