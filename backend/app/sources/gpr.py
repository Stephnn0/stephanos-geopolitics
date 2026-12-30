"""The Geopolitical Risk index of Caldara and Iacoviello, counted from newspaper articles."""

from datetime import timedelta

import xlrd

from app.countries import all_countries
from app.datasets import Dataset

COUNTRY = "GPRC_"  # then ISO alpha-3: that country's share of articles, in percent


def parse_gpr(bodies: list[bytes]) -> dict:
    """Monthly values since 1985: {world: [{month, risk, threats, acts}], countries: {iso3: [...]}}."""
    book = xlrd.open_workbook(file_contents=bodies[0])
    sheet = book.sheet_by_index(0)
    column = {name: i for i, name in enumerate(sheet.row_values(0))}
    known = all_countries()
    countries = {
        name.removeprefix(COUNTRY): i
        for name, i in column.items()
        if str(name).startswith(COUNTRY) and name.removeprefix(COUNTRY) in known
    }
    result: dict = {"world": [], "countries": {iso3: [] for iso3 in countries}}
    for r in range(1, sheet.nrows):
        row = sheet.row_values(r)
        if row[column["GPR"]] == "":  # the workbook starts in 1900, these columns in 1985
            continue
        month = xlrd.xldate_as_datetime(row[column["month"]], book.datemode).strftime("%Y-%m")
        result["world"].append({
            "month": month,
            "risk": round(row[column["GPR"]], 1),
            "threats": round(row[column["GPRT"]], 1),
            "acts": round(row[column["GPRA"]], 1),
        })
        for iso3, i in countries.items():
            if row[i] != "":
                result["countries"][iso3].append({"month": month, "value": round(row[i], 2)})
    if not result["world"]:
        raise ValueError("the risk workbook has no months")
    return result


RISK = Dataset(
    "gpr",
    ("https://www.matteoiacoviello.com/gpr_files/data_gpr_export.xls",),
    parse_gpr,
    timedelta(days=3),
)
