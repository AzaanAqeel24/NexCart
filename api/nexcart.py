"""Vercel ASGI adapter for the storefront's same-origin Python API."""
import os
from urllib.parse import parse_qs, urlencode
from fastapi import FastAPI
from fastapi.responses import JSONResponse

database = os.getenv("NEXCART_DATABASE_URL") or os.getenv("POSTGRES_URL") or os.getenv("DATABASE_URL")
if database and database.startswith(("postgres://", "postgresql://", "postgresql+psycopg://")):
    from backend.main import app as application
else:
    application = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)

    @application.api_route("/{path:path}", methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"])
    async def missing_database(path: str):
        return JSONResponse({"status":"unavailable","detail":"The online database has not been connected yet. Guest shopping is available."}, status_code=503, headers={"Cache-Control":"no-store"})

async def app(scope, receive, send):
    # Vercel rewrites preserve the request URL on ASGI runtimes. The explicit
    # route parameter also handles file-based runtimes that present the target URL.
    if scope["type"] == "http":
        params = parse_qs(scope.get("query_string", b"").decode(), keep_blank_values=True)
        route = params.pop("_nx_route", [None])[0]
        path = scope.get("path", "")
        if route is not None and path in ("/api/nexcart", "/api/nexcart.py", "/api", "/"):
            path = "/api/" + route.lstrip("/")
            scope = {**scope, "path": path, "raw_path": path.encode(), "query_string": urlencode(params, doseq=True).encode()}
    await application(scope, receive, send)
