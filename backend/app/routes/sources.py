"""Where the information comes from: news websites, reporters and datasets."""

from typing import Annotated, Literal

import httpx
from fastapi import APIRouter, HTTPException, Query, Request
from fastapi.responses import Response

from app.articles import stories, top_outlets, top_reporters, totals
from app.outlets import DATA_SOURCES, DOMAIN, known_site, logo, logo_type, outlet_names
from app.routes.deps import Db

router = APIRouter(prefix="/api")


@router.get("/sources")
def sources(conn: Db, days: Literal["7", "30", "400"] = "7") -> dict:
    """The most frequent websites and reporters of a period, and the datasets behind the app."""
    outlets, people = top_outlets(conn, int(days)), top_reporters(conn, int(days))
    names = outlet_names(conn, {o["domain"] for o in outlets} | {d for p in people for d in p["outlets"]})
    return {
        **totals(conn, int(days)),
        "outlets": [{**o, "name": names[o["domain"]]} for o in outlets],
        "reporters": [{**p, "outlets": [{"domain": d, "name": names[d]} for d in p["outlets"]]} for p in people],
        "data": DATA_SOURCES,
    }


@router.get("/stories")
def latest_stories(
    conn: Db,
    reporter: Annotated[str | None, Query(min_length=1, max_length=200)] = None,
    outlet: Annotated[str | None, Query(min_length=1, max_length=200)] = None,
) -> list[dict]:
    """The newest articles of one reporter or one website."""
    if (reporter is None) == (outlet is None):
        raise HTTPException(422, "name a reporter or an outlet")
    return stories(conn, reporter=reporter, outlet=outlet)


@router.get("/logo/{domain}")
async def site_logo(domain: str, request: Request, conn: Db) -> Response:
    client: httpx.AsyncClient = request.app.state.http
    if not DOMAIN.fullmatch(domain) or not known_site(conn, domain):
        raise HTTPException(404, "unknown website")
    body = await logo(conn, client, domain)
    if body is None:
        return Response(status_code=204, headers={"cache-control": "max-age=3600"})  # not an error: many have none
    return Response(body, media_type=logo_type(body), headers={
        "x-content-type-options": "nosniff", "cache-control": "max-age=604800",
    })
