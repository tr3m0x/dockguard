import time
import docker
from docker.errors import DockerException, APIError, ImageNotFound, NotFound
import requests.exceptions
from typing import List, Dict, Any, Tuple, Optional
from datetime import datetime

from app.schemas.container import (
    ContainerSchema, ContainerListResponse, PortMapping,
    ContainerActionResponse, BatchContainerActionResponse, FailedContainerAction,
    CreateContainerRequest, CreateContainerResponse, ContainerMetricsResponse
)
from app.schemas.image import (
    ImageSchema, ImageListResponse, ImageSearchItem, ImageSearchResponse,
    ImagePullRequest, ImagePullResponse, ImageRemoveResponse,
    FailedImageAction, BatchImageRemoveResponse
)
from app.schemas.system import SystemInfoResponse


class DockerDaemonUnavailableException(Exception):
    """Raised when the Docker daemon is unreachable or disconnected."""
    def __init__(self, message: str = "Docker daemon is unreachable. Please check if Docker is running and /var/run/docker.sock is accessible."):
        self.message = message
        super().__init__(self.message)


# In-memory search query cache: query -> (timestamp, list of ImageSearchItem)
_SEARCH_CACHE: Dict[str, Tuple[float, List[ImageSearchItem]]] = {}
_CACHE_TTL_SECONDS = 300  # 5 minutes


class DockerService:
    @staticmethod
    def get_client() -> docker.DockerClient:
        """
        Retrieves a Docker client instance and verifies daemon connectivity.
        Raises DockerDaemonUnavailableException if daemon is unreachable.
        """
        try:
            client = docker.from_env()
            # Verify connectivity
            client.ping()
            return client
        except (DockerException, requests.exceptions.ConnectionError, requests.exceptions.HTTPError, Exception) as e:
            raise DockerDaemonUnavailableException(
                f"Failed to connect to Docker daemon: {str(e)}"
            )

    @staticmethod
    def _format_size(size_bytes: int) -> str:
        """Converts bytes into human-readable representation."""
        if size_bytes <= 0:
            return "0 B"
        units = ["B", "KB", "MB", "GB", "TB"]
        size = float(size_bytes)
        unit_index = 0
        while size >= 1024.0 and unit_index < len(units) - 1:
            size /= 1024.0
            unit_index += 1
        return f"{size:.2f} {units[unit_index]}"

    @classmethod
    def search_images(cls, query: str) -> ImageSearchResponse:
        """
        Searches Docker Hub for images matching the query with 5-minute TTL caching.
        """
        query_clean = query.strip().lower()
        if not query_clean:
            return ImageSearchResponse(query=query, results=[])

        now = time.time()
        # Check cache
        if query_clean in _SEARCH_CACHE:
            cached_time, cached_items = _SEARCH_CACHE[query_clean]
            if now - cached_time < _CACHE_TTL_SECONDS:
                return ImageSearchResponse(query=query, results=cached_items)

        client = cls.get_client()
        try:
            # Query Docker Hub registry via Docker SDK
            raw_results = client.images.search(term=query_clean, limit=12)
            items: List[ImageSearchItem] = []
            for res in raw_results:
                items.append(ImageSearchItem(
                    name=res.get("name", ""),
                    description=res.get("description"),
                    is_official=res.get("is_official", False),
                    is_automated=res.get("is_automated", False),
                    star_count=res.get("star_count", 0)
                ))

            # Store in cache
            _SEARCH_CACHE[query_clean] = (now, items)
            return ImageSearchResponse(query=query, results=items)
        except Exception as e:
            raise Exception(f"Failed to search Docker Hub for '{query}': {str(e)}")

    @classmethod
    def pull_image(cls, image_name: str) -> ImagePullResponse:
        """
        Pulls a Docker image from registry (Docker Hub) by name/tag.
        """
        clean_name = image_name.strip()
        if not clean_name:
            raise ValueError("Image name cannot be empty")

        if ":" in clean_name and not clean_name.startswith("sha256:"):
            repo, tag = clean_name.rsplit(":", 1)
        else:
            repo, tag = clean_name, "latest"

        client = cls.get_client()
        try:
            # Pull image from Docker registry
            client.images.pull(repository=repo, tag=tag)
            full_target = f"{repo}:{tag}"
            
            # Fetch pulled image to retrieve ID
            pulled_img = client.images.get(full_target)
            return ImagePullResponse(
                status="success",
                image=full_target,
                id=pulled_img.id if hasattr(pulled_img, 'id') else None,
                message=f"Successfully pulled {full_target}"
            )
        except ImageNotFound:
            raise Exception(f"Image '{clean_name}' not found on Docker Hub registry.")
        except APIError as e:
            raise Exception(f"Docker Engine API error while pulling '{clean_name}': {e.explanation or str(e)}")
        except Exception as e:
            raise Exception(f"Failed to pull image '{clean_name}': {str(e)}")

    @classmethod
    def start_container(cls, container_id: str) -> ContainerActionResponse:
        """Start a stopped Docker container by ID."""
        client = cls.get_client()
        try:
            container = client.containers.get(container_id)
            current_state = container.status.lower()
            if current_state == 'running':
                return ContainerActionResponse(
                    status="error",
                    id=container_id,
                    action="start",
                    message=f"Container '{container.name}' is already running."
                )
            container.start()
            container.reload()
            return ContainerActionResponse(
                status="success",
                id=container_id,
                action="start",
                message=f"Container '{container.name}' started successfully."
            )
        except NotFound:
            raise Exception(f"Container '{container_id}' not found.")
        except APIError as e:
            raise Exception(f"Failed to start container '{container_id}': {e.explanation or str(e)}")

    @classmethod
    def stop_container(cls, container_id: str, timeout: int = 10) -> ContainerActionResponse:
        """Stop a running Docker container by ID."""
        client = cls.get_client()
        try:
            container = client.containers.get(container_id)
            current_state = container.status.lower()
            if current_state != 'running':
                return ContainerActionResponse(
                    status="error",
                    id=container_id,
                    action="stop",
                    message=f"Container '{container.name}' is not running (state: {current_state})."
                )
            container.stop(timeout=timeout)
            container.reload()
            return ContainerActionResponse(
                status="success",
                id=container_id,
                action="stop",
                message=f"Container '{container.name}' stopped successfully."
            )
        except NotFound:
            raise Exception(f"Container '{container_id}' not found.")
        except APIError as e:
            raise Exception(f"Failed to stop container '{container_id}': {e.explanation or str(e)}")

    @classmethod
    def batch_start_containers(cls, container_ids: List[str]) -> BatchContainerActionResponse:
        """Start multiple containers, collecting successes and failures."""
        successful: List[str] = []
        failed: List[FailedContainerAction] = []
        for cid in container_ids:
            try:
                result = cls.start_container(cid)
                if result.status == "success":
                    successful.append(cid)
                else:
                    failed.append(FailedContainerAction(id=cid, error=result.message))
            except Exception as e:
                failed.append(FailedContainerAction(id=cid, error=str(e)))
        return BatchContainerActionResponse(
            action="start",
            total=len(container_ids),
            successful=successful,
            failed=failed
        )

    @classmethod
    def batch_stop_containers(cls, container_ids: List[str]) -> BatchContainerActionResponse:
        """Stop multiple containers, collecting successes and failures."""
        successful: List[str] = []
        failed: List[FailedContainerAction] = []
        for cid in container_ids:
            try:
                result = cls.stop_container(cid)
                if result.status == "success":
                    successful.append(cid)
                else:
                    failed.append(FailedContainerAction(id=cid, error=result.message))
            except Exception as e:
                failed.append(FailedContainerAction(id=cid, error=str(e)))
        return BatchContainerActionResponse(
            action="stop",
            total=len(container_ids),
            successful=successful,
            failed=failed
        )

    @classmethod
    def remove_container(cls, container_id: str, force: bool = False) -> ContainerActionResponse:
        """Remove a Docker container. Fails if running and force=False."""
        client = cls.get_client()
        try:
            container = client.containers.get(container_id)
            container_name = container.name
            current_state = container.status.lower()
            if current_state == 'running' and not force:
                return ContainerActionResponse(
                    status="error",
                    id=container_id,
                    action="remove",
                    message=f"Container '{container_name}' is currently running. Stop it before removing, or use force removal."
                )
            container.remove(force=force)
            return ContainerActionResponse(
                status="success",
                id=container_id,
                action="remove",
                message=f"Container '{container_name}' removed successfully."
            )
        except NotFound:
            raise Exception(f"Container '{container_id}' not found.")
        except APIError as e:
            raise Exception(f"Failed to remove container '{container_id}': {e.explanation or str(e)}")

    @classmethod
    def batch_remove_containers(cls, container_ids: List[str], force: bool = False) -> BatchContainerActionResponse:
        """Remove multiple containers, collecting successes and failures."""
        successful: List[str] = []
        failed: List[FailedContainerAction] = []
        for cid in container_ids:
            try:
                result = cls.remove_container(cid, force=force)
                if result.status == "success":
                    successful.append(cid)
                else:
                    failed.append(FailedContainerAction(id=cid, error=result.message))
            except Exception as e:
                failed.append(FailedContainerAction(id=cid, error=str(e)))
        return BatchContainerActionResponse(
            action="remove",
            total=len(container_ids),
            successful=successful,
            failed=failed
        )

    @classmethod
    def remove_image(cls, image_id: str, force: bool = False) -> ImageRemoveResponse:
        """Remove a local Docker image. Handles 'image in use by container' errors."""
        client = cls.get_client()
        try:
            image = client.images.get(image_id)
            image_name = image.tags[0] if image.tags else image.short_id
            client.images.remove(image=image_id, force=force)
            return ImageRemoveResponse(
                status="success",
                id=image_id,
                message=f"Image '{image_name}' removed successfully."
            )
        except ImageNotFound:
            raise Exception(f"Image '{image_id}' not found.")
        except APIError as e:
            explanation = e.explanation or str(e)
            # Docker returns a specific error when image is used by a container
            if 'is using' in explanation.lower() or 'used by' in explanation.lower() or 'in use' in explanation.lower():
                raise Exception(f"Image '{image_id}' is in use by one or more containers. Remove those containers first or use force removal.")
            raise Exception(f"Failed to remove image '{image_id}': {explanation}")

    @classmethod
    def batch_remove_images(cls, image_ids: List[str], force: bool = False) -> BatchImageRemoveResponse:
        """Remove multiple images, collecting successes and failures."""
        successful: List[str] = []
        failed: List[FailedImageAction] = []
        for iid in image_ids:
            try:
                result = cls.remove_image(iid, force=force)
                if result.status == "success":
                    successful.append(iid)
                else:
                    failed.append(FailedImageAction(id=iid, error=result.message))
            except Exception as e:
                failed.append(FailedImageAction(id=iid, error=str(e)))
        return BatchImageRemoveResponse(
            total=len(image_ids),
            successful=successful,
            failed=failed
        )

    @classmethod
    def create_container(cls, payload: CreateContainerRequest) -> CreateContainerResponse:
        """
        Creates (and optionally starts) a new Docker container.
        Auto-pulls the image if not present locally.
        """
        client = cls.get_client()
        image_name = payload.image.strip()
        if not image_name:
            raise ValueError("Image name is required to create a container.")

        # Ensure image is present locally, otherwise pull it
        try:
            client.images.get(image_name)
        except ImageNotFound:
            try:
                cls.pull_image(image_name)
            except Exception as pull_err:
                raise Exception(f"Image '{image_name}' is not local and auto-pull failed: {str(pull_err)}")

        # Format ports for Docker SDK (e.g. {'80/tcp': 8080})
        ports_dict = {}
        for pb in payload.ports:
            if pb.host_port and pb.container_port:
                key = f"{pb.container_port.strip()}/{pb.protocol.strip().lower()}"
                try:
                    hp = int(pb.host_port.strip())
                except ValueError:
                    hp = pb.host_port.strip()
                ports_dict[key] = hp

        # Format environment variables dictionary
        env_dict = {}
        for ev in payload.environment:
            if ev.key.strip():
                env_dict[ev.key.strip()] = ev.value.strip()

        # Build restart policy dict
        restart_policy = None
        if payload.restart_policy and payload.restart_policy.lower() != "no":
            restart_policy = {"Name": payload.restart_policy.lower()}

        kwargs: Dict[str, Any] = {
            "image": image_name,
            "detach": True,
        }

        container_name = payload.name.strip() if payload.name and payload.name.strip() else None
        if container_name:
            kwargs["name"] = container_name

        if payload.command and payload.command.strip():
            kwargs["command"] = payload.command.strip()

        if ports_dict:
            kwargs["ports"] = ports_dict

        if env_dict:
            kwargs["environment"] = env_dict

        if restart_policy:
            kwargs["restart_policy"] = restart_policy

        try:
            container = client.containers.create(**kwargs)
            state = "created"

            if payload.start_immediately:
                container.start()
                container.reload()
                state = container.status.lower()

            clean_name = container.name.lstrip('/') if container.name else container.short_id

            return CreateContainerResponse(
                status="success",
                id=container.id,
                name=clean_name,
                state=state,
                message=f"Container '{clean_name}' successfully created{ ' and started' if payload.start_immediately else ''}."
            )
        except APIError as e:
            explanation = e.explanation or str(e)
            if e.status_code == 409 or "Conflict" in explanation:
                raise Exception(f"A container named '{container_name}' already exists. Please choose a different name.")
            raise Exception(f"Docker API error creating container: {explanation}")
        except Exception as e:
            raise Exception(f"Failed to create container: {str(e)}")

    @classmethod
    def get_containers(cls) -> ContainerListResponse:
        """Fetch all containers (running and stopped) and serialize details."""
        client = cls.get_client()
        raw_containers = client.containers.list(all=True)

        container_schemas: List[ContainerSchema] = []
        running_count = 0
        exited_count = 0

        for c in raw_containers:
            attrs = c.attrs or {}
            state_info = attrs.get('State', {})
            raw_state = state_info.get('Status', c.status or 'unknown').lower()

            if raw_state == 'running':
                running_count += 1
            else:
                exited_count += 1

            # Resolve image tag or fallback
            image_name = "<none>"
            if c.image and c.image.tags:
                image_name = c.image.tags[0]
            elif attrs.get('Config', {}).get('Image'):
                image_name = attrs['Config']['Image']
            elif c.image:
                image_name = c.image.short_id

            # Clean name (remove leading slash)
            clean_name = c.name.lstrip('/') if c.name else "unnamed"

            # Parse ports mapping
            ports_list: List[PortMapping] = []
            raw_ports = attrs.get('NetworkSettings', {}).get('Ports') or {}
            for container_port, bindings in raw_ports.items():
                port_type = "tcp"
                p_num = container_port
                if "/" in container_port:
                    p_num, port_type = container_port.split("/", 1)

                if bindings and isinstance(bindings, list):
                    for binding in bindings:
                        ports_list.append(PortMapping(
                            private_port=p_num,
                            public_ip=binding.get('HostIp'),
                            public_port=binding.get('HostPort'),
                            type=port_type
                        ))
                else:
                    ports_list.append(PortMapping(
                        private_port=p_num,
                        public_ip=None,
                        public_port=None,
                        type=port_type
                    ))

            # Command string representation
            cmd_raw = attrs.get('Config', {}).get('Cmd')
            cmd_str = " ".join(cmd_raw) if isinstance(cmd_raw, list) else (cmd_raw or None)

            # Security-related fields
            host_config = attrs.get('HostConfig', {})
            privileged = host_config.get('Privileged', False)
            user = attrs.get('Config', {}).get('User')
            
            # Extract mount information
            mounts_list = []
            mounts_data = attrs.get('Mounts', [])
            if isinstance(mounts_data, list):
                for mount in mounts_data:
                    source = mount.get('Source', '')
                    destination = mount.get('Destination', '')
                    if source and destination:
                        mounts_list.append(f"{source}:{destination}")

            container_schemas.append(ContainerSchema(
                id=c.id,
                short_id=c.short_id,
                name=clean_name,
                image=image_name,
                status=c.status or raw_state,
                state=raw_state,
                created=attrs.get('Created'),
                ports=ports_list,
                labels=attrs.get('Config', {}).get('Labels') or {},
                command=cmd_str,
                privileged=privileged,
                user=user,
                mounts=mounts_list
            ))

        return ContainerListResponse(
            count=len(container_schemas),
            running_count=running_count,
            exited_count=exited_count,
            containers=container_schemas
        )

    @classmethod
    def get_images(cls) -> ImageListResponse:
        """Fetch all local Docker images and serialize details."""
        client = cls.get_client()
        raw_images = client.images.list()

        image_schemas: List[ImageSchema] = []
        total_size_bytes = 0

        for img in raw_images:
            attrs = img.attrs or {}
            size_bytes = attrs.get('Size', 0)
            total_size_bytes += size_bytes
            size_mb = round(size_bytes / (1024 * 1024), 2)
            formatted_size = cls._format_size(size_bytes)

            repo_tags = img.tags or []
            if repo_tags:
                first_tag = repo_tags[0]
                if ":" in first_tag:
                    repo, tag = first_tag.rsplit(":", 1)
                else:
                    repo, tag = first_tag, "latest"
            else:
                repo, tag = "<none>", "<none>"

            created_timestamp = attrs.get('Created')

            image_schemas.append(ImageSchema(
                id=img.id,
                short_id=img.short_id if hasattr(img, 'short_id') else img.id[:12],
                repository=repo,
                tag=tag,
                tags=repo_tags,
                size_bytes=size_bytes,
                size_mb=size_mb,
                size_formatted=formatted_size,
                created=created_timestamp
            ))

        return ImageListResponse(
            count=len(image_schemas),
            total_size_formatted=cls._format_size(total_size_bytes),
            images=image_schemas
        )

    @classmethod
    def get_system_info(cls) -> SystemInfoResponse:
        """Fetch high-level daemon status and summary statistics."""
        try:
            client = cls.get_client()
            version_info = client.version()
            containers = cls.get_containers()
            images = cls.get_images()

            return SystemInfoResponse(
                docker_connected=True,
                docker_version=version_info.get("Version"),
                containers_total=containers.count,
                containers_running=containers.running_count,
                containers_stopped=containers.exited_count,
                images_count=images.count,
                total_image_size_formatted=images.total_size_formatted,
                os_type=version_info.get("Os"),
                architecture=version_info.get("Arch"),
                error=None
            )
        except DockerDaemonUnavailableException as exc:
            return SystemInfoResponse(
                docker_connected=False,
                error=exc.message
            )

    @classmethod
    def get_container_stats(cls, container_id: str, prev_raw_stats: Optional[Dict[str, Any]] = None) -> Tuple[ContainerMetricsResponse, Dict[str, Any]]:
        """
        Retrieves current single-shot stats for container_id,
        calculates CPU %, Memory %, Network RX/TX, Disk I/O, PIDs, Restart Count, and Uptime.
        Returns (ContainerMetricsResponse, raw_stats_dict) to pass as prev_raw_stats for subsequent CPU calculation.
        """
        client = cls.get_client()
        try:
            container = client.containers.get(container_id)
            stats = container.stats(stream=False)
            container.reload()
            attrs = container.attrs or {}
            state_info = attrs.get('State', {})
            clean_name = container.name.lstrip('/') if container.name else container.short_id

            # 1. CPU % calculation
            cpu_stats = stats.get('cpu_stats', {})
            precpu_stats = prev_raw_stats.get('cpu_stats', {}) if prev_raw_stats else stats.get('precpu_stats', {})

            cpu_delta = cpu_stats.get('cpu_usage', {}).get('total_usage', 0) - precpu_stats.get('cpu_usage', {}).get('total_usage', 0)
            system_cpu_delta = cpu_stats.get('system_cpu_usage', 0) - precpu_stats.get('system_cpu_usage', 0)

            online_cpus = cpu_stats.get('online_cpus')
            if not online_cpus:
                percpu = cpu_stats.get('cpu_usage', {}).get('percpu_usage')
                online_cpus = len(percpu) if percpu else 1

            if system_cpu_delta > 0.0 and cpu_delta > 0.0:
                cpu_percent = (cpu_delta / system_cpu_delta) * online_cpus * 100.0
            else:
                cpu_percent = 0.0

            cpu_percent = round(min(max(cpu_percent, 0.0), 100.0 * online_cpus), 2)

            # 2. Memory usage & limit
            memory_stats = stats.get('memory_stats', {})
            usage = memory_stats.get('usage', 0)
            stats_detail = memory_stats.get('stats', {})
            inactive_file = stats_detail.get('inactive_file') or stats_detail.get('total_inactive_file') or 0
            usage = max(0, usage - inactive_file)
            limit = memory_stats.get('limit', 0)
            memory_percent = round((usage / limit) * 100.0, 2) if limit > 0 else 0.0

            # 3. Network RX / TX
            networks = stats.get('networks', {})
            network_rx = sum(net.get('rx_bytes', 0) for net in networks.values()) if networks else 0
            network_tx = sum(net.get('tx_bytes', 0) for net in networks.values()) if networks else 0

            # 4. Disk I/O
            blkio_stats = stats.get('blkio_stats', {})
            disk_read = 0
            disk_write = 0
            service_bytes = blkio_stats.get('io_service_bytes_recursive') or []
            if isinstance(service_bytes, list):
                for entry in service_bytes:
                    op = entry.get('op', '').lower()
                    val = entry.get('value', 0)
                    if op == 'read':
                        disk_read += val
                    elif op == 'write':
                        disk_write += val

            # 5. PIDs
            pids = stats.get('pids_stats', {}).get('current', 0)

            # 6. Restart count & Uptime
            restart_count = attrs.get('RestartCount', 0)
            started_at_str = state_info.get('StartedAt')
            uptime_seconds = 0
            uptime_str = "0s"

            if started_at_str and state_info.get('Running', False):
                try:
                    clean_iso = started_at_str.split('.')[0].replace('Z', '')
                    started_dt = datetime.fromisoformat(clean_iso)
                    delta = datetime.utcnow() - started_dt
                    uptime_seconds = max(0, int(delta.total_seconds()))
                    
                    days, remainder = divmod(uptime_seconds, 86400)
                    hours, remainder = divmod(remainder, 3600)
                    minutes, seconds = divmod(remainder, 60)
                    parts = []
                    if days > 0: parts.append(f"{days}d")
                    if hours > 0: parts.append(f"{hours}h")
                    if minutes > 0: parts.append(f"{minutes}m")
                    parts.append(f"{seconds}s")
                    uptime_str = " ".join(parts)
                except Exception:
                    uptime_str = "Unknown"

            metrics_response = ContainerMetricsResponse(
                id=container.id,
                name=clean_name,
                timestamp=datetime.utcnow().isoformat() + "Z",
                cpu_percent=cpu_percent,
                memory_usage=usage,
                memory_limit=limit,
                memory_percent=memory_percent,
                network_rx_bytes=network_rx,
                network_tx_bytes=network_tx,
                disk_read_bytes=disk_read,
                disk_write_bytes=disk_write,
                pids=pids,
                restart_count=restart_count,
                uptime=uptime_str,
                uptime_seconds=uptime_seconds,
                state=state_info.get('Status', container.status or 'running').lower()
            )

            return metrics_response, stats
        except NotFound:
            raise Exception(f"Container '{container_id}' not found.")
        except APIError as e:
            raise Exception(f"Docker API error fetching stats for '{container_id}': {e.explanation or str(e)}")

    @classmethod
    def create_container_exec(cls, container_id: str, cols: int = 80, rows: int = 24) -> Tuple[str, Any, str]:
        """
        Creates an interactive TTY exec instance inside container_id.
        Tries shells in fallback order: /bin/bash -> /bin/sh -> /bin/ash.
        Returns (exec_id, raw_socket, shell_path).
        """
        client = cls.get_client()
        api_client = client.api

        # Verify container exists and is running
        try:
            container = client.containers.get(container_id)
            if container.status.lower() != 'running':
                raise Exception(f"Container '{container.name}' is not running (state: {container.status}). Terminal shell requires a running container.")
        except NotFound:
            raise Exception(f"Container '{container_id}' not found.")

        shells = ["/bin/bash", "/bin/sh", "/bin/ash"]
        last_err = None

        for shell in shells:
            try:
                exec_instance = api_client.exec_create(
                    container=container_id,
                    cmd=[shell],
                    tty=True,
                    stdin=True,
                    stdout=True,
                    stderr=True,
                    environment={"TERM": "xterm-256color"}
                )
                exec_id = exec_instance["Id"]
                sock = api_client.exec_start(exec_id, socket=True, tty=True)

                # Give the process a brief moment (50ms) to attempt startup
                time.sleep(0.05)
                inspect_info = api_client.exec_inspect(exec_id)
                if inspect_info.get("Running") is False:
                    exit_code = inspect_info.get("ExitCode")
                    if exit_code is not None and exit_code != 0:
                        # Process died immediately (likely shell does not exist)
                        try:
                            sock.close()
                        except Exception:
                            pass
                        raise Exception(f"Shell '{shell}' exited immediately with code {exit_code}.")

                # Set initial terminal size
                try:
                    api_client.exec_resize(exec_id, height=rows, width=cols)
                except Exception:
                    pass

                return exec_id, sock, shell
            except Exception as e:
                last_err = e
                continue

        raise Exception(f"Failed to start interactive shell in container '{container_id}': {str(last_err)}")

    @classmethod
    def resize_container_exec(cls, exec_id: str, cols: int, rows: int):
        """Resizes the pseudo-TTY window for an active container exec session."""
        try:
            client = cls.get_client()
            api_client = client.api
            api_client.exec_resize(exec_id, height=rows, width=cols)
        except Exception as e:
            pass

    @classmethod
    def stream_container_logs(cls, container_id: str, tail: int = 500, follow: bool = True):
        """
        Streams container logs, demultiplexing stdout (1) and stderr (2)
        if TTY is disabled, or yielding raw stdout if TTY is enabled.
        Yields tuples: (stream_type: str, message: bytes)
        """
        import struct
        client = cls.get_client()
        api_client = client.api

        try:
            container_info = api_client.inspect_container(container_id)
            has_tty = container_info["Config"]["Tty"]
        except NotFound:
            raise Exception(f"Container '{container_id}' not found.")
        except Exception as e:
            raise Exception(f"Failed to inspect container '{container_id}': {str(e)}")

        params = {
            "stdout": 1,
            "stderr": 1,
            "stream": 1 if follow else 0,
            "logs": 1,
            "tail": tail
        }

        try:
            sock = api_client.attach_socket(container_id, params=params)
        except Exception as e:
            raise Exception(f"Failed to attach log socket: {str(e)}")

        raw_sock = getattr(sock, "_sock", sock)

        try:
            if has_tty:
                # Direct streaming without headers
                while True:
                    data = raw_sock.recv(4096)
                    if not data:
                        break
                    yield "stdout", data
            else:
                # Multiplexed streaming
                while True:
                    header = raw_sock.recv(8)
                    if not header or len(header) < 8:
                        break

                    stream_type_val = header[0]
                    stream_type = "stdout" if stream_type_val == 1 else "stderr"

                    frame_size = struct.unpack(">I", header[4:8])[0]

                    payload = b""
                    while len(payload) < frame_size:
                        chunk = raw_sock.recv(frame_size - len(payload))
                        if not chunk:
                            break
                        payload += chunk

                    if not payload:
                        break

                    yield stream_type, payload
        except Exception:
            pass
        finally:
            try:
                raw_sock.close()
            except Exception:
                pass



