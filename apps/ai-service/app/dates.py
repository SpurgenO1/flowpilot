"""Finding dates in OCR text and file names.

Indian certificates write dates many ways: 31-03-2031, 31/03/2031, 31.03.2031,
2031-03-31, 31st March, 2031, March 31, 2031, 31 Mar 2031. Day comes before
month in numeric dates (dd-mm-yyyy), as everywhere in India.
"""

from __future__ import annotations

import re
from datetime import date

MONTHS = {m: i + 1 for i, m in enumerate(["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"])}
MONTHS["sept"] = 9

_SEP = r"[-_./ ]"
_ISO = re.compile(rf"\b((?:19|20)\d{{2}}){_SEP}(\d{{1,2}}){_SEP}(\d{{1,2}})\b")
_DMY = re.compile(rf"\b(\d{{1,2}}){_SEP}(\d{{1,2}}){_SEP}((?:19|20)\d{{2}})\b")
_MONTH = r"(jan|feb|mar|apr|may|jun|jul|aug|sept|sep|oct|nov|dec)[a-z]*\.?"
_D_MON_Y = re.compile(rf"\b(\d{{1,2}})(?:st|nd|rd|th)?(?:\s+of)?[-_ ,.]*{_MONTH}[-_ ,.]*((?:19|20)\d{{2}})\b")
_MON_D_Y = re.compile(rf"\b{_MONTH}[-_ ,.]*(\d{{1,2}})(?:st|nd|rd|th)?[-_ ,.]+((?:19|20)\d{{2}})\b")

# "valid till", "valid up to", "expires on", "validity upto", "date of expiry";
# Hindi "वैधता तिथि", "समाप्ति तिथि"; Tamil "காலாவதி தேதி" (expiry date)
_VALIDITY_CUE = re.compile(
    r"valid(?:ity)?\s*(?:till|until|upto|up\s*to|through|thru)|expir(?:es|y|ing)(?:\s*date)?(?:\s*on)?|date\s*of\s*expiry|lease\s*period\s*ends"
    r"|वैधता\s*(?:तिथि|अवधि)?|समाप्ति\s*(?:की\s*)?तिथि|காலாவதி\s*(?:தேதி|நாள்)",
    re.I,
)
# Hindi and Tamil put the date first: "31/07/2027 तक वैध है", "31/07/2027 வரை செல்லுபடியாகும்"
_VALIDITY_CUE_AFTER_DATE = re.compile(r"(?:तक|पर्यंत)\s*(?:वैध|मान्य)|வரை\s*(?:செல்லுபடி|செல்லும்)")
_ISSUE_CUE = re.compile(r"\bdated\b|date\s*of\s*issue|issued\s*on|\bdate\s*:|जारी\s*करने\s*की\s*तिथि|दिनांक|வழங்கிய\s*தேதி|தேதி", re.I)


def _make(y: int, m: int, d: int) -> date | None:
    try:
        return date(y, m, d)
    except ValueError:
        return None


def all_dates(text: str) -> list[tuple[int, date]]:
    """Every date in the text with its position, in reading order."""
    s = text.lower().replace("_", " ")  # file names: land_lease_valid_2031-03-31.pdf
    found: dict[int, date] = {}
    for m in _ISO.finditer(s):
        if (d := _make(int(m[1]), int(m[2]), int(m[3]))):
            found.setdefault(m.start(), d)
    for m in _DMY.finditer(s):
        if (d := _make(int(m[3]), int(m[2]), int(m[1]))):
            found.setdefault(m.start(), d)
    for m in _D_MON_Y.finditer(s):
        if (d := _make(int(m[3]), MONTHS[m[2]], int(m[1]))):
            found.setdefault(m.start(), d)
    for m in _MON_D_Y.finditer(s):
        if (d := _make(int(m[3]), MONTHS[m[1]], int(m[2]))):
            found.setdefault(m.start(), d)
    return sorted(found.items())


def find_date(text: str) -> date | None:
    """The first date in the text, if any."""
    dates = all_dates(text)
    return dates[0][1] if dates else None


def _after_cue(text: str, cue: re.Pattern[str], window: int = 60) -> date | None:
    dates = all_dates(text)
    for m in cue.finditer(text.replace("_", " ")):
        for pos, d in dates:
            if m.end() <= pos <= m.end() + window:
                return d
    return None


def _before_cue(text: str, cue: re.Pattern[str], window: int = 25) -> date | None:
    dates = all_dates(text)
    for m in cue.finditer(text):
        for pos, d in reversed(dates):
            if m.start() - window <= pos < m.start():
                return d
    return None


def validity_date(text: str, today: date) -> tuple[date | None, str]:
    """The date a document stops being valid, and how it was found.

    Prefers a date right after words like "valid till" (or right before the
    Hindi and Tamil equivalents); otherwise the latest date that is still in
    the future (issue dates are in the past).
    """
    if (d := _after_cue(text, _VALIDITY_CUE)) or (d := _before_cue(text, _VALIDITY_CUE_AFTER_DATE)):
        return d, "cue"
    future = [d for _, d in all_dates(text) if d > today]
    if future:
        return max(future), "latest"
    return None, "none"


def issue_date(text: str) -> date | None:
    return _after_cue(text, _ISSUE_CUE) or find_date(text)
