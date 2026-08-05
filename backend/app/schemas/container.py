from typing import Optional, List, Dict, Any
# pyrefly: ignore [missing-import]
from pydantic import BaseModel, Field


class PortMapping(BaseModel):
    private_port: str
    public_ip: Optional[str] = None
    public_port: Optional[str] = None
    type: str = "tcp"


class ContainerSchema(BaseModel):
    id: str = Field(..., description="Full container SHA-256 ID")
    short_id: str = Field(..., description="Truncated container ID (12 chars)")
    name: str = Field(..., description="Container name without leading slash")
    image: str = Field(..., description="Container image repository and tag")
    status: str = Field(..., description="Human-readable status string (e.g., 'Up 2 hours', 'Exited (0) 5 minutes ago')")
    state: str = Field(..., description="Raw state (e.g., 'running', 'exited', 'paused', 'restarting')")
    created: Optional[str] = Field(None, description="ISO timestamp of container creation")
    ports: List[PortMapping] = Field(default_factory=list, description="List of mapped ports")
    labels: Dict[str, str] = Field(default_factory=dict, description="Container labels")
    command: Optional[str] = Field(None, description="Container entrypoint command")
    privileged: bool = Field(False, description="Whether container runs in privileged mode")
    user: Optional[str] = Field(None, description="User running the container (e.g., 'root', '1000', 'appuser')")
    mounts: List[str] = Field(default_factory=list, description="List of mounted volumes and paths")


class ContainerListResponse(BaseModel):
    count: int
    running_count: int
    exited_count: int
    containers: List[ContainerSchema]


class ContainerActionResponse(BaseModel):
    status: str = Field(..., description="'success' or 'error'")
    id: str = Field(..., description="Container ID that was acted upon")
    action: str = Field(..., description="Action performed: 'start', 'stop', or 'remove'")
    message: str = Field(..., description="Human-readable result message")


class FailedContainerAction(BaseModel):
    id: str
    error: str


class BatchContainerActionRequest(BaseModel):
    container_ids: List[str] = Field(..., min_length=1, description="List of container IDs to act upon")


class BatchContainerActionResponse(BaseModel):
    action: str
    total: int
    successful: List[str]
    failed: List[FailedContainerAction]


class PortBinding(BaseModel):
    host_port: str = Field(..., description="Host port e.g. '8080'")
    container_port: str = Field(..., description="Container internal port e.g. '80'")
    protocol: str = Field("tcp", description="'tcp' or 'udp'")


class EnvVar(BaseModel):
    key: str = Field(..., description="Environment variable key")
    value: str = Field(..., description="Environment variable value")


class CreateContainerRequest(BaseModel):
    image: str = Field(..., description="Docker image name e.g. 'nginx:latest'")
    name: Optional[str] = Field(None, description="Optional custom container name")
    command: Optional[str] = Field(None, description="Optional command override")
    restart_policy: str = Field("no", description="Restart policy: 'no', 'always', 'on-failure', 'unless-stopped'")
    start_immediately: bool = Field(True, description="Whether to start container right after creation")
    ports: List[PortBinding] = Field(default_factory=list, description="Port mappings")
    environment: List[EnvVar] = Field(default_factory=list, description="Environment variables")


class CreateContainerResponse(BaseModel):
    status: str = Field("success", description="'success' or 'error'")
    id: str = Field(..., description="Created container ID")
    name: str = Field(..., description="Container name")
    state: str = Field(..., description="Current state of container ('running' or 'created')")
    message: str = Field(..., description="Status message")


class ContainerMetricsResponse(BaseModel):
    id: str = Field(..., description="Container SHA-256 ID")
    name: str = Field(..., description="Container name")
    timestamp: str = Field(..., description="ISO 8601 timestamp of snapshot")
    cpu_percent: float = Field(0.0, description="CPU utilization percentage")
    memory_usage: int = Field(0, description="Memory usage in bytes")
    memory_limit: int = Field(0, description="Total allocated memory limit in bytes")
    memory_percent: float = Field(0.0, description="Memory utilization percentage")
    network_rx_bytes: int = Field(0, description="Total received network bytes across interfaces")
    network_tx_bytes: int = Field(0, description="Total transmitted network bytes across interfaces")
    disk_read_bytes: int = Field(0, description="Total disk read bytes")
    disk_write_bytes: int = Field(0, description="Total disk write bytes")
    pids: int = Field(0, description="Current active process count")
    restart_count: int = Field(0, description="Number of times container has restarted")
    uptime: str = Field("0s", description="Human readable uptime duration")
    uptime_seconds: int = Field(0, description="Uptime duration in seconds")
    state: str = Field("running", description="Current container execution state")


