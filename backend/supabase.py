from __future__ import annotations

from typing import Any
from urllib.parse import urlencode

import httpx
from fastapi import HTTPException

from config import Settings


class SupabaseClient:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.base_url = settings.supabase_url.rstrip("/")

    def _headers(self, service: bool = False) -> dict[str, str]:
        key = self.settings.supabase_service_key if service else self.settings.supabase_anon_key
        return {
            "apikey": key,
            "Authorization": f"Bearer {key}",
            "Content-Type": "application/json",
        }

    async def select(
        self,
        table: str,
        *,
        service: bool = False,
        columns: str = "*",
        filters: dict[str, str] | None = None,
    ) -> list[dict[str, Any]]:
        params = {"select": columns}
        if filters:
            params.update(filters)
        url = f"{self.base_url}/rest/v1/{table}?{urlencode(params)}"
        async with httpx.AsyncClient(timeout=20.0) as client:
            response = await client.get(url, headers=self._headers(service=service))
        return self._handle_json(response)

    async def insert(
        self,
        table: str,
        payload: Any,
        *,
        service: bool = False,
        return_rows: bool = True,
    ) -> Any:
        headers = self._headers(service=service)
        headers["Prefer"] = "return=representation" if return_rows else "return=minimal"
        url = f"{self.base_url}/rest/v1/{table}"
        async with httpx.AsyncClient(timeout=20.0) as client:
            response = await client.post(url, headers=headers, json=payload)
        return self._handle_json(response)

    async def patch(
        self,
        table: str,
        payload: dict[str, Any],
        *,
        filters: dict[str, str],
        service: bool = True,
    ) -> Any:
        headers = self._headers(service=service)
        headers["Prefer"] = "return=representation"
        url = f"{self.base_url}/rest/v1/{table}?{urlencode(filters)}"
        async with httpx.AsyncClient(timeout=20.0) as client:
            response = await client.patch(url, headers=headers, json=payload)
        return self._handle_json(response)

    async def delete(self, table: str, *, filters: dict[str, str], service: bool = True) -> Any:
        headers = self._headers(service=service)
        headers["Prefer"] = "return=representation"
        url = f"{self.base_url}/rest/v1/{table}?{urlencode(filters)}"
        async with httpx.AsyncClient(timeout=20.0) as client:
            response = await client.delete(url, headers=headers)
        return self._handle_json(response)

    async def signup(self, email: str, password: str) -> dict[str, Any]:
        url = f"{self.base_url}/auth/v1/signup"
        payload = {"email": email, "password": password}
        headers = self._headers(service=False)
        async with httpx.AsyncClient(timeout=20.0) as client:
            response = await client.post(url, headers=headers, json=payload)
        return self._handle_json(response)

    async def login(self, email: str, password: str) -> dict[str, Any]:
        url = f"{self.base_url}/auth/v1/token?grant_type=password"
        payload = {"email": email, "password": password}
        headers = self._headers(service=False)
        async with httpx.AsyncClient(timeout=20.0) as client:
            response = await client.post(url, headers=headers, json=payload)
        return self._handle_json(response)

    async def request_password_reset(self, email: str, redirect_to: str) -> dict[str, Any]:
        url = f"{self.base_url}/auth/v1/recover"
        payload = {"email": email}
        headers = self._headers(service=False)
        async with httpx.AsyncClient(timeout=20.0) as client:
            response = await client.post(url, headers=headers, params={"redirect_to": redirect_to}, json=payload)
        return self._handle_json(response)

    async def update_password(self, access_token: str, password: str) -> dict[str, Any]:
        url = f"{self.base_url}/auth/v1/user"
        headers = {
            **self._headers(service=False),
            "Authorization": f"Bearer {access_token}",
        }
        async with httpx.AsyncClient(timeout=20.0) as client:
            response = await client.put(url, headers=headers, json={"password": password})
        return self._handle_json(response)

    @staticmethod
    def _handle_json(response: httpx.Response) -> Any:
        try:
            payload = response.json() if response.text else None
        except ValueError:
            payload = None
        if response.is_success:
            return payload
        message = "Supabase request failed"
        if isinstance(payload, dict):
            message = payload.get("msg") or payload.get("message") or payload.get("error_description") or message
        raise HTTPException(status_code=response.status_code, detail=message)
