"""Where each country's resources are. Stored with the app; made by scripts/build_resources.py."""

import json
from functools import cache
from pathlib import Path

PATH = Path(__file__).parent / "data" / "resources.json"

# In the order the page shows them. Their names and colors are in frontend/src/country/resources/kinds.ts.
KINDS = ["minerals", "fields", "hydro", "nuclear", "wind", "solar", "geothermal", "biomass", "coal", "gas", "oil", "data"]


@cache
def _all() -> dict[str, dict[str, list]]:
    return json.loads(PATH.read_text(encoding="utf-8"))


def resources(iso3: str) -> dict[str, list]:
    """Kind -> [latitude, longitude, name, megawatts or mineral or None], largest first."""
    return _all().get(iso3, {})
