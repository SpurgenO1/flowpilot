from datetime import date

from app.dates import all_dates, find_date, issue_date, validity_date

TODAY = date(2026, 10, 22)


def test_numeric_formats_read_day_first():
    assert find_date("valid till 31-03-2031") == date(2031, 3, 31)
    assert find_date("valid till 31/03/2031") == date(2031, 3, 31)
    assert find_date("valid till 31.03.2031") == date(2031, 3, 31)
    assert find_date("valid till 2031-03-31") == date(2031, 3, 31)


def test_written_months():
    assert find_date("valid till 31st March, 2031") == date(2031, 3, 31)
    assert find_date("expires on March 31, 2031") == date(2031, 3, 31)
    assert find_date("upto 5 Sept 2027") == date(2027, 9, 5)
    assert find_date("on the 1st of June 2030") == date(2030, 6, 1)


def test_file_names_with_underscores():
    assert find_date("land_lease_deed_valid_2056-03-31.pdf") == date(2056, 3, 31)
    assert find_date("fire_noc_31_03_2027.pdf") == date(2027, 3, 31)


def test_impossible_dates_are_ignored():
    assert all_dates("31-02-2030 and 2030-13-01") == []


def test_validity_prefers_the_cue_over_other_dates():
    text = "Issued on 12/01/2026. This certificate is valid up to 11-01-2027. Renewal due 2030-01-01."
    assert validity_date(text, TODAY) == (date(2027, 1, 11), "cue")


def test_validity_falls_back_to_latest_future_date():
    text = "Executed 01-04-2026 between the parties for the period ending 31-03-2056."
    assert validity_date(text, TODAY) == (date(2056, 3, 31), "latest")
    assert validity_date("Signed 01-04-2020", TODAY) == (None, "none")


def test_issue_date():
    assert issue_date("Ref 22/7 dated 14.08.2026, valid till 13.08.2027") == date(2026, 8, 14)
