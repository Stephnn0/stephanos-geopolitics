import json
from pathlib import Path

import pytest

GEOJSON = Path(__file__).resolve().parents[2] / "frontend" / "public" / "countries.geojson"


@pytest.fixture(scope="session")
def geojson() -> dict:
    return json.loads(GEOJSON.read_text(encoding="utf-8"))
