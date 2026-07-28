from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    PROJECT_NAME: str = "Writer's Diary API"
    LOG_LEVEL: str = "INFO"
    
    # Environment variables (defaults provided for local dev)
    DATABASE_URL: str = "postgresql+asyncpg://postgres:postgres@localhost:5432/writers_diary"
    NEXT_PUBLIC_API_URL: str = "http://localhost:3000"
    OPENROUTER_API_KEY: str = ""
    
    # Clerk keys (placeholders for T6)
    CLERK_SECRET_KEY: str = ""
    CLERK_PUBLISHABLE_KEY: str = ""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore"
    )


settings = Settings()