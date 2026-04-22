from functools import lru_cache
import os
from pathlib import Path
from dotenv import load_dotenv
from pydantic import BaseModel

# Load .env from project root (one level up from backend/)
env_path = Path(__file__).parent.parent / ".env"
load_dotenv(dotenv_path=env_path)


class Settings(BaseModel):
    supabase_url: str
    supabase_anon_key: str
    supabase_service_key: str
    admin_email: str
    frontend_origin: str = "http://localhost:5173"
    delivery_fee: int = 29
    admin_session_secret: str = "change-me"


@lru_cache
def get_settings() -> Settings:
    return Settings(
        supabase_url=os.getenv("SUPABASE_URL", ""),
        supabase_anon_key=os.getenv("SUPABASE_ANON_KEY", ""),
        supabase_service_key=os.getenv("SUPABASE_SERVICE_KEY", ""),
        admin_email=os.getenv("ADMIN_EMAIL", "admin@freshmart.in"),
        frontend_origin=os.getenv("FRONTEND_ORIGIN", "http://localhost:5173"),
        delivery_fee=int(os.getenv("DELIVERY_FEE", "29")),
        admin_session_secret=os.getenv("ADMIN_SESSION_SECRET", "change-me"),
    )
