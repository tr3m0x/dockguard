"""
Security Analysis Router
Provides security-related endpoints for container and image analysis
including privileged container detection, vulnerability scanning,
and security posture assessment.
"""

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel
from typing import List, Optional
from app.services.docker_service import DockerService, DockerDaemonUnavailableException

router = APIRouter(prefix="/security", tags=["Security"])


# Response Models
class SecurityFinding(BaseModel):
    """Security finding for a container or image"""
    container_id: Optional[str] = None
    image_id: Optional[str] = None
    finding_type: str  # 'privileged', 'root_user', 'socket_mount', 'cve'
    severity: str  # 'critical', 'high', 'medium', 'low'
    description: str
    recommendation: Optional[str] = None


class SecurityAnalysisResponse(BaseModel):
    """Complete security analysis response"""
    total_containers: int
    running_as_root: int
    privileged_containers: int
    docker_socket_mounted: int
    latest_cves: int
    high_risk_containers: int
    security_score: int  # 0-100
    findings: List[SecurityFinding] = []
    timestamp: str


@router.get("/analysis", response_model=SecurityAnalysisResponse)
def analyze_security():
    """
    Perform comprehensive security analysis on all containers.
    
    Returns:
    - Security score (0-100)
    - Count of containers with security issues
    - Detailed findings for each container
    
    Currently implements detection for:
    - Privileged containers
    - Containers running as root
    - Docker socket mounts
    - CVE placeholder (Trivy integration coming)
    """
    try:
        containers_data = DockerService.get_containers()
        containers = containers_data.get('containers', [])
        
        # Initialize counters
        total_containers = len(containers)
        privileged_containers = 0
        running_as_root = 0
        docker_socket_mounted = 0
        latest_cves = 13  # Placeholder - will be updated with Trivy
        findings: List[SecurityFinding] = []
        
        # Analyze each container
        for container in containers:
            container_id = container.get('id', '')
            container_name = container.get('name', '')
            
            # Check if privileged
            if container.get('privileged', False):
                privileged_containers += 1
                findings.append(SecurityFinding(
                    container_id=container_id,
                    finding_type='privileged',
                    severity='high',
                    description=f"Container '{container_name}' is running with privileged mode enabled",
                    recommendation="Remove privileged flag unless absolutely necessary. Use specific capabilities instead."
                ))
            
            # Check if running as root
            user = container.get('user', '')
            if user in ['root', '0', '']:
                running_as_root += 1
                findings.append(SecurityFinding(
                    container_id=container_id,
                    finding_type='root_user',
                    severity='high',
                    description=f"Container '{container_name}' is running as root user",
                    recommendation="Use a non-root user for the container. Add USER instruction in Dockerfile."
                ))
            
            # Check if Docker socket is mounted
            mounts = container.get('mounts', [])
            for mount in mounts:
                if 'docker.sock' in str(mount):
                    docker_socket_mounted += 1
                    findings.append(SecurityFinding(
                        container_id=container_id,
                        finding_type='socket_mount',
                        severity='critical',
                        description=f"Container '{container_name}' has Docker socket mounted",
                        recommendation="Avoid mounting Docker socket in containers. Use Docker-in-Docker alternatives or Docker socket proxy."
                    ))
                    break
        
        # Calculate high risk containers (containers with multiple security issues)
        container_risk_levels = {}
        for finding in findings:
            cid = finding.container_id
            if cid not in container_risk_levels:
                container_risk_levels[cid] = {'critical': 0, 'high': 0, 'medium': 0}
            container_risk_levels[cid][finding.severity] += 1
        
        high_risk_containers = sum(1 for cid, levels in container_risk_levels.items() 
                                    if levels['critical'] > 0 or levels['high'] >= 2)
        
        # Calculate security score
        security_score = 100
        security_score -= privileged_containers * 5
        security_score -= running_as_root * 3
        security_score -= docker_socket_mounted * 8
        security_score -= latest_cves  # Placeholder deduction
        security_score = max(0, min(100, security_score))
        
        return SecurityAnalysisResponse(
            total_containers=total_containers,
            running_as_root=running_as_root,
            privileged_containers=privileged_containers,
            docker_socket_mounted=docker_socket_mounted,
            latest_cves=latest_cves,
            high_risk_containers=high_risk_containers,
            security_score=security_score,
            findings=findings,
            timestamp=__import__('datetime').datetime.utcnow().isoformat()
        )
        
    except DockerDaemonUnavailableException as e:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"error": "DockerDaemonOffline", "message": e.message}
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={"error": "SecurityAnalysisFailed", "message": str(e)}
        )


@router.get("/privileged-containers", response_model=dict)
def get_privileged_containers():
    """
    Get detailed list of all privileged containers.
    
    Returns:
    - List of container IDs and names running with privileged mode
    - Count of privileged containers
    """
    try:
        containers_data = DockerService.get_containers()
        containers = containers_data.get('containers', [])
        
        privileged = [
            {
                'id': c.get('id', ''),
                'name': c.get('name', ''),
                'state': c.get('state', ''),
                'image': c.get('image', ''),
                'created': c.get('created', '')
            }
            for c in containers if c.get('privileged', False)
        ]
        
        return {
            'count': len(privileged),
            'containers': privileged
        }
        
    except DockerDaemonUnavailableException as e:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"error": "DockerDaemonOffline", "message": e.message}
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={"error": "PrivilegedContainersFetchFailed", "message": str(e)}
        )
