"""Pure-Python FSRS-4.5 (Free Spaced Repetition Scheduler) engine for Code408 Studio.

Implements the standard FSRS-4.5 memory model (Stability S, Difficulty D,
Retrievability R(t) = (1 + F * t / S)^C) with zero third-party dependencies.
Ratings: 1 = Again (重来), 2 = Hard (困难), 3 = Good (良好), 4 = Easy (掌握).
"""
from __future__ import annotations

import datetime
import math
from typing import Any

# Official FSRS-4.5 default 19 parameters
W = (
    0.40255, 1.18385, 3.173, 15.69105,
    7.1949, 0.5345, 1.4604, 0.0046,
    1.54575, 0.1192, 1.01925, 1.9395,
    0.11, 0.29605, 2.2698, 0.2315,
    2.9898, 0.51655, 0.6621,
)
FACTOR = 19.0 / 81.0
DECAY = -0.5
REQUEST_RETENTION = 0.90
MAX_INTERVAL_DAYS = 365


def utc_now() -> datetime.datetime:
    return datetime.datetime.now(datetime.timezone.utc)


def iso_str(dt: datetime.datetime) -> str:
    return dt.replace(microsecond=0).isoformat().replace("+00:00", "Z")


def parse_iso(val: str | None) -> datetime.datetime | None:
    if not val:
        return None
    try:
        return datetime.datetime.fromisoformat(val.replace("Z", "+00:00"))
    except ValueError:
        return None


def clamp(v: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, v))


def retrievability(stability: float, elapsed_days: float) -> float:
    if stability <= 0:
        return 0.0
    t = max(0.0, elapsed_days)
    return float((1.0 + FACTOR * t / stability) ** DECAY)


def _init_stability(rating: int) -> float:
    return max(0.1, W[clamp_rating(rating) - 1])


def _init_difficulty(rating: int) -> float:
    r = clamp_rating(rating)
    return clamp(W[4] - math.exp(W[5] * (r - 1)) + 1.0, 1.0, 10.0)


def clamp_rating(rating: int) -> int:
    return int(clamp(int(rating), 1, 4))


def _next_difficulty(d: float, rating: int) -> float:
    delta = -W[6] * (rating - 3.0)
    d_next = d + delta * ((10.0 - d) / 9.0)
    # Mean reversion toward initial Easy difficulty
    d0_easy = _init_difficulty(4)
    d_reverted = W[7] * d0_easy + (1.0 - W[7]) * d_next
    return clamp(d_reverted, 1.0, 10.0)


def _next_recall_stability(d: float, s: float, r: float, rating: int) -> float:
    hard_penalty = W[15] if rating == 2 else 1.0
    easy_bonus = W[16] if rating == 4 else 1.0
    growth = (
        math.exp(W[8])
        * (11.0 - d)
        * (s ** (-W[9]))
        * (math.exp((1.0 - r) * W[10]) - 1.0)
        * hard_penalty
        * easy_bonus
    )
    return max(0.1, s * (1.0 + growth))


def _next_forget_stability(d: float, s: float, r: float) -> float:
    return max(
        0.1,
        W[11]
        * (d ** (-W[12]))
        * (((s + 1.0) ** W[13]) - 1.0)
        * math.exp((1.0 - r) * W[14]),
    )


def _next_interval_days(stability: float, retention: float = REQUEST_RETENTION) -> int:
    raw = (stability / FACTOR) * ((retention ** (1.0 / DECAY)) - 1.0)
    return int(clamp(round(raw), 1, MAX_INTERVAL_DAYS))


def default_card_state(question_id: str, chapter_id: str) -> dict[str, Any]:
    return {
        "question_id": question_id,
        "chapter_id": chapter_id,
        "state": "new",
        "stability": 0.0,
        "difficulty": 5.0,
        "reps": 0,
        "lapses": 0,
        "scheduled_days": 0,
        "last_review_at": None,
        "due_at": iso_str(utc_now()),
    }


def review_card(card: dict[str, Any] | None, rating: int, *, question_id: str, chapter_id: str, now: datetime.datetime | None = None) -> dict[str, Any]:
    now_dt = now or utc_now()
    r = clamp_rating(rating)
    cur = dict(card) if card else default_card_state(question_id, chapter_id)

    reps = int(cur.get("reps") or 0)
    lapses = int(cur.get("lapses") or 0)
    s = float(cur.get("stability") or 0.0)
    d = float(cur.get("difficulty") or 5.0)
    prev_dt = parse_iso(cur.get("last_review_at"))

    if reps == 0 or s <= 0:
        new_s = _init_stability(r)
        new_d = _init_difficulty(r)
        if r == 1:
            lapses += 1
            next_state = "relearning"
            days = 0
            due_dt = now_dt + datetime.timedelta(minutes=10)
        else:
            next_state = "review"
            days = max(1, _next_interval_days(new_s))
            if r == 2:
                days = max(1, min(days, 1))
            elif r == 3:
                days = max(1, days)
            elif r == 4:
                days = max(3, days)
            due_dt = now_dt + datetime.timedelta(days=days)
    else:
        elapsed = max(0.0, (now_dt - prev_dt).total_seconds() / 86400.0) if prev_dt else 0.0
        ret = retrievability(s, elapsed)
        new_d = _next_difficulty(d, r)
        if r == 1:
            new_s = _next_forget_stability(new_d, s, ret)
            lapses += 1
            next_state = "relearning"
            days = 0
            due_dt = now_dt + datetime.timedelta(minutes=10)
        else:
            new_s = _next_recall_stability(new_d, s, ret, r)
            next_state = "review"
            days = _next_interval_days(new_s)
            if r == 2:
                days = max(1, int(round(days * 0.8)))
            elif r == 4:
                days = max(days + 1, int(round(days * 1.3)))
            days = int(clamp(days, 1, MAX_INTERVAL_DAYS))
            due_dt = now_dt + datetime.timedelta(days=days)

    return {
        "question_id": question_id,
        "chapter_id": chapter_id,
        "state": next_state,
        "stability": round(new_s, 4),
        "difficulty": round(new_d, 4),
        "reps": reps + 1,
        "lapses": lapses,
        "scheduled_days": days,
        "last_review_at": iso_str(now_dt),
        "due_at": iso_str(due_dt),
        "retrievability_now": 1.0,
    }


def format_interval_label(days: int) -> str:
    if days <= 0:
        return "10 分钟后"
    if days == 1:
        return "1 天后"
    if days < 30:
        return f"{days} 天后"
    months = round(days / 30.0, 1)
    return f"{months} 个月后"


def preview_intervals(card: dict[str, Any] | None, *, question_id: str, chapter_id: str, now: datetime.datetime | None = None) -> dict[int, str]:
    now_dt = now or utc_now()
    out: dict[int, str] = {}
    for rating in (1, 2, 3, 4):
        sim = review_card(card, rating, question_id=question_id, chapter_id=chapter_id, now=now_dt)
        out[rating] = format_interval_label(int(sim["scheduled_days"]))
    return out
