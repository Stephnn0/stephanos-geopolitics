"""Tension score: share of a country's geopolitical coverage that is about conflict.

A media signal, not a risk rating. All tunable constants live here.
"""

MENTION_CAP = 100  # weight(event) = min(num_mentions, MENTION_CAP)
VERBAL_CONFLICT_WEIGHT = 0.35  # quad_class 3 counts this much relative to quad_class 4
DAMPING = 50  # added to the denominator; damps thinly covered countries
MIN_EVENTS = 10  # fewer events in the window -> no score


def tension_score(m3: float, m4: float, total: float, n: int) -> float | None:
    """0-100, rounded to 1 decimal; None with fewer than MIN_EVENTS events.

    m3, m4, total are sums of capped mention weights (verbal conflict, material conflict, all).
    """
    if n < MIN_EVENTS:
        return None
    return round(100 * (m4 + VERBAL_CONFLICT_WEIGHT * m3) / (total + DAMPING), 1)
