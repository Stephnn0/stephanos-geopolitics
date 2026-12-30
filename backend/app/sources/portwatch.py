"""Usual ship traffic through straits and canals (UN Global Platform; IMF PortWatch)."""

import json
from datetime import timedelta

from app.datasets import Dataset


def parse_chokepoints(bodies: list[bytes]) -> list[dict]:
    """[{id, name, lat, lon, ships_per_day, tankers_per_day}], busiest first."""
    reply = json.loads(bodies[0])
    rows = [f["attributes"] for f in reply.get("features", [])]
    if not rows:  # ArcGIS reports errors in the body of a successful answer
        raise ValueError(f"PortWatch sent no chokepoints: {reply.get('error')}")

    def per_day(ships: int | None) -> float | None:
        return None if ships is None else round(ships / 365, 1)

    points = [
        {
            "id": r["portid"],
            "name": r["portname"],
            "lat": r["lat"],
            "lon": r["lon"],
            "ships_per_day": per_day(r["vessel_count_total"]),
            "tankers_per_day": per_day(r["vessel_count_tanker"]),
        }
        for r in rows
    ]
    return sorted(points, key=lambda p: -(p["ships_per_day"] or 0))


CHOKEPOINTS = Dataset(
    "chokepoints",
    (
        "https://services9.arcgis.com/weJ1QsnbMYJlCHdG/ArcGIS/rest/services/"
        "PortWatch_chokepoints_database/FeatureServer/0/query"
        "?where=1%3D1&outFields=*&returnGeometry=false&f=json",
    ),
    parse_chokepoints,
    timedelta(days=30),
)
