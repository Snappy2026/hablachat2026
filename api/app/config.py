import os
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    # Anthropic AI (Claude Haiku 4.5) API Settings
    ANTHROPIC_API_KEY: str = "your_anthropic_api_key_here"
    ANTHROPIC_BASE_URL: str = "https://api.anthropic.com/v1"
    ANTHROPIC_MODEL: str = "claude-haiku-4-5-20251001"

    # Venice AI Settings (Uncensored Cloud LLM - Dolphin-Mistral-24B-Venice-Edition)
    VENICE_API_KEY: str = os.getenv("VENICE_API_KEY", "")
    VENICE_BASE_URL: str = os.getenv("VENICE_BASE_URL", "https://api.venice.ai/api/v1")
    VENICE_MODEL: str = os.getenv("VENICE_MODEL", "venice-uncensored-1-2")

    # Legacy alias support
    MOONSHOT_API_KEY: str = ""
    MOONSHOT_BASE_URL: str = ""
    MOONSHOT_MODEL: str = ""


    # Telnyx Messaging Settings (Instant UK & EU numbers)
    TELNYX_API_KEY: str = os.getenv("TELNYX_API_KEY", "")

    # Zernio SMS Settings (UK & EU numbers + Unified Messaging)
    ZERNIO_API_KEY: str = os.getenv("ZERNIO_API_KEY", "")
    ZERNIO_BASE_URL: str = os.getenv("ZERNIO_BASE_URL", "https://zernio.com/api/v1")
    ZERNIO_FROM_NUMBER: str = os.getenv("ZERNIO_FROM_NUMBER", "")

    # httpSMS Central SIM Hub Settings
    HTTPSMS_API_KEY: str = os.getenv("HTTPSMS_API_KEY", "")
    HTTPSMS_FROM_NUMBER: str = os.getenv("HTTPSMS_FROM_NUMBER", "")

    # Evolution API (WhatsApp Web Gateway) Settings
    EVOLUTION_API_URL: str = os.getenv("EVOLUTION_API_URL", "")
    EVOLUTION_API_KEY: str = os.getenv("EVOLUTION_API_KEY", "")
    EVOLUTION_INSTANCE: str = os.getenv("EVOLUTION_INSTANCE", "hablachat")

    # ClientEye worker (Railway — always-on number checks)
    CLIENTYE_WORKER_URL: str = os.getenv("CLIENTYE_WORKER_URL", "")
    CLIENTYE_WORKER_KEY: str = os.getenv("CLIENTYE_WORKER_KEY", "")
    CLIENTYE_UUID: str = os.getenv("CLIENTYE_UUID", "")
    STRIPE_PUBLISHABLE_KEY: str = os.getenv("STRIPE_PUBLISHABLE_KEY", "pk_live_51SzkD5FBujpvbBXm92Ip2lz7GSeYnQmE62kgp4VFICpKqGBYbHCNEqaBuymgUU1BJtzrfLNXxuom6e9ay2hj6upy00YHFvCIQi")
    STRIPE_SECRET_KEY: str = os.getenv("STRIPE_SECRET_KEY", "")

    # Database and Application Settings
    DATABASE_URL: str = "sqlite:////tmp/massage_bot.db"
    AUTO_REPLY_DEFAULT: bool = True
    CONFIDENCE_THRESHOLD: float = 0.85
    SECRET_KEY: str = "super-secret-massage-bot-key-2026"

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore"
    )

settings = Settings()
