from urllib.parse import ParseResult, urlparse, urlunparse


def resolve_candidate_base_urls(base_url: str) -> list[str]:
    normalized = _normalize_localhost(base_url.rstrip("/"))
    candidates = [normalized]

    parsed = urlparse(normalized)
    if parsed.hostname == "127.0.0.1" and parsed.port == 3001:
        fallback = _replace_port(parsed, 3000)
        if fallback not in candidates:
            candidates.append(fallback)

    return candidates


def _normalize_localhost(base_url: str) -> str:
    parsed = urlparse(base_url)
    if parsed.hostname != "localhost":
        return base_url
    return urlunparse(parsed._replace(netloc=_build_netloc(parsed, hostname="127.0.0.1")))


def _replace_port(parsed: ParseResult, port: int) -> str:
    return urlunparse(parsed._replace(netloc=_build_netloc(parsed, port=port)))


def _build_netloc(
    parsed: ParseResult,
    *,
    hostname: str | None = None,
    port: int | None = None,
) -> str:
    username = parsed.username or ""
    password = parsed.password or ""
    auth = username
    if password:
        auth = f"{auth}:{password}"
    if auth:
        auth = f"{auth}@"

    resolved_host = hostname or parsed.hostname or ""
    resolved_port = parsed.port if port is None else port
    if resolved_port is None:
        return f"{auth}{resolved_host}"
    return f"{auth}{resolved_host}:{resolved_port}"
