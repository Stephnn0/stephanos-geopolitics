from app.people import missed, people


def test_names_are_spelled_as_names():
    assert people("joe biden;volodymyr zelensky;mitch mcconnell;ursula von der leyen", "") == [
        "Joe Biden", "Volodymyr Zelensky", "Mitch McConnell", "Ursula von der Leyen",
    ]


def test_places_and_single_words_are_not_people():
    places = "3#Las Vegas, Nevada, United States#US#USNV#36.1#-115.1#847388;1#Chad#CD#CD#15#19#CD"
    assert people("las vegas;steve hill;putin;las vegas", places) == ["Steve Hill"]


def test_spellings_of_one_name_are_joined():
    assert people("volodymyr zelenskyy;volodymyr zelenskiy", "") == ["Volodymyr Zelensky"]


def test_common_mistakes_in_the_list_are_left_out_or_joined():
    assert people("whatsapp linkedin;joe raedle getty;prime minister;khan younis;marine le pen", "") == ["Marine Le Pen"]
    assert people("tayyip erdo;tayyip erdogan;sergei lavrov;sergey lavrov", "") == ["Recep Tayyip Erdogan", "Sergey Lavrov"]


def test_leaders_missing_from_the_list_are_found_among_all_names():
    assert missed("Emmanuel Macron,120;Paris,140;Xi Jinping's,200;Mohammed Bin Salman,9") == ["Emmanuel Macron", "Mohammed bin Salman"]
    assert missed("") == []


def test_empty_field():
    assert people("", "") == []
