"""Yearly figures of a country."""

import json

import httpx
import pytest

from app.sources.series import FIRST_YEAR, parse


def reply(*rows):
    return json.dumps([{"page": 1}, [{"indicator": {"id": i}, "date": str(y), "value": v} for i, y, v in rows]]).encode()


def test_each_figure_has_one_value_a_year_and_gaps_stay_empty():
    got = parse([reply(("NY.GDP.MKTP.CD", 2002, 5.5), ("NY.GDP.MKTP.CD", 2000, 4), ("IT.NET.USER.ZS", 2001, None), ("SP.POP.TOTL", 2001, 0))])
    assert got["years"] == [FIRST_YEAR, 2001, 2002]
    assert got["figures"] == {"people": [None, 0, None], "gdp": [4, None, 5.5]}


def test_a_country_the_bank_does_not_list_has_nothing_but_another_message_is_an_error():
    message = lambda id_: json.dumps([{"message": [{"id": id_, "value": "no"}]}]).encode()  # noqa: E731
    assert parse([message("120")]) == {"years": [], "figures": {}}
    with pytest.raises(IndexError):
        parse([message("105")])


def test_route(online):
    asked = []
    online.replies["api.worldbank.org"] = lambda r: asked.append(str(r.url)) or httpx.Response(200, content=reply(("SP.POP.TOTL", 2000, 7)))
    got = online.get("/api/country/FRA/series").json()
    assert got["figures"] == {"people": [7]} and got["stale"] is False
    assert "/country/FRA/indicator/" in asked[0]
    assert online.get("/api/country/ZZZ/series").status_code == 404
