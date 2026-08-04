# DockGuard

> Container security platform for Docker.
>
> DockGuard combines container management, runtime observability,
> vulnerability assessment, and security analysis into a unified
> developer-friendly platform.

---

## Vision

Modern container environments require far more than simply starting and stopping containers.

Developers and security teams often rely on multiple disconnected tools:

- Docker CLI
- Portainer
- Trivy
- Falco
- Docker Bench
- cAdvisor
- Prometheus
- Grafana

DockGuard aims to bring these capabilities together into a single security-first platform focused on Docker.

The long-term objective is to provide a modern interface for understanding **what containers are running, how they behave, whether they are secure, and how they should be hardened.**

---

## Why DockGuard?

Container security is fragmented.

Managing containers is easy.

Understanding their security posture is not.

DockGuard focuses on:

- Container visibility
- Runtime observability
- Vulnerability management
- Security posture assessment
- Threat detection
- Container hardening
- Incident investigation

rather than only lifecycle management.

---

## Current Architecture

                   React Frontend
                         │
                   REST / WebSocket
                         │
                  FastAPI Backend
            ┌────────────┴────────────┐
            │                         │
      Docker SDK                PostgreSQL
            │
      Docker Engine
            │
      Linux Kernel
            │
    Namespaces • cgroups • OverlayFS

## Future architecture

                      DockGuard
                          │
          ┌───────────────┼────────────────┐
          │               │                │
      Docker API      Trivy Scanner     eBPF Agent
          │               │                │
      Containers     Vulnerabilities   Runtime Events
          │               │                │
          └───────────────┼────────────────┘
                          │
                     Risk Engine
                          │
                  Alerts & Dashboard

---

# Current Features
[x] Container Management<br/>
[x] Container Creation Suite<br/>
[x] Image Management <br/>
[x] System & Engine Integration<br/>
[x] Container Logs<br/>
[x] Interactive Terminal for containers<br/>

...