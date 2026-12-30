"""Fill the archive since 2020. Safe to stop and start again, and while the app is running."""

import asyncio
import logging
from concurrent.futures import ProcessPoolExecutor
from datetime import UTC, datetime

import httpx

from app.db import connect
from app.main import DEFAULT_DB_PATH, USER_AGENT
from app.past import MAX_PARALLEL, load_past


async def main() -> None:
    logging.basicConfig(level=logging.WARNING, format="%(message)s")
    conn = connect(DEFAULT_DB_PATH)
    conn.execute("PRAGMA busy_timeout = 60000")  # the running app writes too
    with ProcessPoolExecutor(MAX_PARALLEL) as pool:
        async with httpx.AsyncClient(timeout=120, headers={"User-Agent": USER_AGENT}) as client:
            loaded, failed = await load_past(
                conn, client, datetime.now(UTC).date(), pool=pool,
                progress=lambda done, total: print(f"{done} of {total} weeks", flush=True),
            )
    conn.close()
    print(f"Loaded {loaded} weeks." + (f" {failed} failed: run this again to retry them." if failed else ""))


if __name__ == "__main__":
    asyncio.run(main())
