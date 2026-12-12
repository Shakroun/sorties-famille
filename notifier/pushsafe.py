"""Envoi sûr des notifications web : seulement vers les vrais services, 10 s maximum, aucune redirection."""
from __future__ import annotations

import json
import re

# Même liste que la contrainte de la base (migration 0008).
_ALLOWED = re.compile(
    r"^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com"
    r"|[a-z0-9-]+(\.[a-z0-9-]+)*\.push\.apple\.com|[a-z0-9-]+(\.[a-z0-9-]+)*\.notify\.windows\.com)/"
)
TIMEOUT_S = 10


def is_allowed_endpoint(url) -> bool:
    return isinstance(url, str) and bool(_ALLOWED.match(url))


def _webpush():
    from pywebpush import webpush
    return webpush


def send(sub: dict, payload: dict, vapid_private_key: str, app_url: str) -> None:
    """Lève ValueError si l'adresse n'est pas un service connu ; les erreurs réseau remontent telles quelles."""
    if not is_allowed_endpoint((sub or {}).get("endpoint")):
        raise ValueError("service de notification inconnu")
    import requests
    session = requests.Session()
    session.max_redirects = 0
    _webpush()(subscription_info=sub, data=json.dumps(payload),
               vapid_private_key=vapid_private_key, vapid_claims={"sub": app_url},
               timeout=TIMEOUT_S, requests_session=session)
