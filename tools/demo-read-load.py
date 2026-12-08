"""Mesure locale des lectures sur un serveur Livraison en profil demo."""
import argparse
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
import getpass
import http.cookiejar
import json
import math
import statistics
from threading import Event
import time
from urllib.parse import urlencode
from urllib.request import (
    build_opener, HTTPCookieProcessor, HTTPRedirectHandler, ProxyHandler, Request,
)

PATHS = {
    "detail": "/api/orders/1",
    "list": "/api/orders?page=0&size=20",
    "search": "/api/orders?reference=DEMO-000&page=0&size=20",
    "dashboard": "/api/dashboard/pulse",
    "analytics": "/api/statistics/analytics",
}


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def new_session():
    cookies = http.cookiejar.CookieJar()
    opener = build_opener(ProxyHandler({}), NoRedirect(), HTTPCookieProcessor(cookies))
    return opener, cookies


def authenticate(base, password):
    opener, cookies = new_session()
    with opener.open(base + "/api/auth/csrf", timeout=5):
        token = next(cookie.value for cookie in cookies if cookie.name == "XSRF-TOKEN")
    credentials = urlencode({"username": "demo-admin", "password": password}).encode()
    login = Request(base + "/api/auth/login", credentials, {"X-XSRF-TOKEN": token})
    with opener.open(login, timeout=5) as response:
        if response.status != 204:
            raise RuntimeError("Connexion de démonstration refusée")
    return opener


def traffic(base, session, stop):
    rows = []
    for _ in range(10):
        for name, path in PATHS.items():
            if stop.is_set():
                return rows
            start = time.monotonic()
            try:
                with session.open(base + path, timeout=4) as response:
                    response.read()
            except OSError as error:
                stop.set()
                rows.append((name, None, getattr(error, "code", type(error).__name__)))
                return rows
            rows.append((name, (time.monotonic() - start) * 1000, None))
    return rows


def metrics(rows, duration):
    by_endpoint = defaultdict(list)
    errors = []
    for name, elapsed, error in rows:
        if error is None:
            by_endpoint[name].append(elapsed)
        else:
            errors.append({"endpoint": name, "error": error})
    latencies = {}
    for name, values in by_endpoint.items():
        ordered = sorted(values)
        latencies[name] = {
            "n": len(ordered),
            "p50_ms": round(statistics.median(ordered), 1),
            "p95_ms": round(ordered[math.ceil(.95 * len(ordered)) - 1], 1),
            "p99_ms": round(ordered[math.ceil(.99 * len(ordered)) - 1], 1) if len(ordered) >= 100 else None,
        }
    return {"requests": len(rows), "elapsed_s": round(duration, 2), "requests_per_s": round(len(rows) / duration, 1),
            "errors": errors, "latencies": latencies}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=4281)
    parser.add_argument("--workers", type=int, choices=[1, 5, 10, 25, 50], default=1)
    parser.add_argument("--heavy", action="store_true", help="autorise explicitement 25 ou 50 sessions")
    args = parser.parse_args()
    if not 1024 <= args.port <= 65535:
        parser.error("Port local invalide")
    if args.workers >= 25 and not args.heavy:
        parser.error("25 ou 50 sessions nécessitent --heavy")
    base = f"http://127.0.0.1:{args.port}"
    opener, _ = new_session()
    with opener.open(base + "/app/connexion", timeout=5) as response:
        if b'name="livraison-environment" content="demo"' not in response.read():
            parser.error("Le serveur local ne déclare pas le profil demo")
    password = getpass.getpass("Mot de passe de demo-admin : ")
    sessions = [authenticate(base, password) for _ in range(args.workers)]
    stop = Event()
    start = time.monotonic()
    with ThreadPoolExecutor(max_workers=args.workers) as executor:
        started = [executor.submit(traffic, base, session, stop) for session in sessions]
        rows = [row for future in started for row in future.result()]
    result = metrics(rows, time.monotonic() - start)
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 1 if result["errors"] else 0


if __name__ == "__main__":
    raise SystemExit(main())
