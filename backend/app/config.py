import os


class Settings:
    PROJECT_NAME: str = "DockGuard"
    VERSION: str = "1.0.0"
    API_PREFIX: str = "/api"
    
    # CORS Configuration
    CORS_ORIGINS: list[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "*"
    ]
    
    DOCKER_SOCKET: str = os.getenv("DOCKER_HOST", "unix:///var/run/docker.sock")


settings = Settings()
