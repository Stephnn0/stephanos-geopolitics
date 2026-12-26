from app.scoring import tension_score


def test_score():
    assert tension_score(m3=100, m4=100, total=350, n=40) == 33.8


def test_score_needs_ten_events():
    assert tension_score(m3=0, m4=500, total=500, n=9) is None


def test_all_cooperation_is_zero():
    assert tension_score(m3=0, m4=0, total=400, n=30) == 0.0


def test_ten_events_is_enough():
    assert tension_score(m3=0, m4=10, total=10, n=10) == 16.7
