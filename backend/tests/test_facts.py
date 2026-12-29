import asyncio
from datetime import UTC, datetime, timedelta

import httpx
import pytest

from app.db import connect
from app.facts import FactsClient, FactsUnavailable, parse_indicator


def row(iso3="FRA", value=68.5, year="2024"):
    return {"countryiso3code": iso3, "date": year, "value": value}


def test_parse_indicator():
    body = [{"page": 1}, [row(), row("DEU", None), row("", 1), row("CHN", 3, "2023")]]
    assert parse_indicator(body) == {"FRA": [68.5, 2024], "CHN": [3, 2023]}


@pytest.mark.parametrize("body", [[{"message": [{"id": "120"}]}], {}, [{"page": 1}, None]])
def test_parse_indicator_rejects_an_error_body(body):
    with pytest.raises(ValueError):
        parse_indicator(body)


class FakeBank:
    def __init__(self):
        self.calls, self.down = [], set()

    def __call__(self, request):
        indicator = request.url.path.rsplit("/", 1)[1]
        self.calls.append(indicator)
        if indicator in self.down or "all" in self.down:
            raise httpx.ConnectError("offline", request=request)
        assert dict(request.url.params) == {"format": "json", "mrnev": "1", "per_page": "400"}
        return httpx.Response(200, json=[{"page": 1}, [row(value=len(indicator))]])


@pytest.fixture
def bank():
    return FakeBank()


@pytest.fixture
def now():
    return [datetime(2026, 12, 25, tzinfo=UTC)]


@pytest.fixture
def facts(tmp_path, bank, now):
    path = tmp_path / "geo.db"
    connect(path).close()
    http = httpx.AsyncClient(transport=httpx.MockTransport(bank))
    return FactsClient(http, path, now=lambda: now[0])


def get(facts, *codes):
    async def go():
        return await asyncio.gather(*(facts.get(c) for c in codes))

    return asyncio.run(go())


def test_facts_always_have_a_year(facts):
    [found] = get(facts, "FRA")
    assert [f["label"] for f in found] == [
        "Population", "GDP (US$)", "Inflation (%)", "Military spending (% of GDP)"
    ]
    assert found[0] == {"label": "Population", "value": 11, "unit": "people", "year": 2024}
    assert all(isinstance(f["year"], int) for f in found)


def test_country_missing_from_the_response_has_no_facts(facts):
    assert get(facts, "TWN") == [[]]


def test_one_request_per_indicator_for_a_week(facts, bank, now):
    get(facts, "FRA", "TWN")
    now[0] += timedelta(days=6)
    get(facts, "FRA")
    assert len(bank.calls) == 4
    now[0] += timedelta(days=2)
    get(facts, "FRA")
    assert len(bank.calls) == 8


def test_failures_use_the_old_copy_or_skip_that_fact(facts, bank, now):
    bank.down = {"FP.CPI.TOTL.ZG"}
    assert len(get(facts, "FRA")[0]) == 3
    now[0] += timedelta(days=8)
    bank.down = {"all"}
    assert len(get(facts, "FRA")[0]) == 3


def test_nothing_at_all_is_unavailable_not_empty(facts, bank):
    bank.down = {"all"}
    with pytest.raises(FactsUnavailable):
        get(facts, "FRA")
