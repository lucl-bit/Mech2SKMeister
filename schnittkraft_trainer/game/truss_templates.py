"""Fachwerk-Bausteine für die Auswahlaufgaben (Speed Run, Nummern 11-20).

Jede Vorlage liefert ein statisch bestimmtes Fachwerk (m + 3 = 2j) mit Festlager
und Loslager unten sowie die möglichen Lasten. Achsen: x rechts, y unten.
"""
from __future__ import annotations

import random

DOWN, RIGHT, LEFT = (0, 1), (1, 0), (-1, 0)


def _triangle(rng):
    apex = rng.choice([1.0, 2.0, 3.0])
    return ([(0, 0), (apex, -1.5), (4, 0)], [(1, 2), (2, 3), (1, 3)], (1, 3),
            [(2, DOWN), (2, RIGHT), (2, LEFT)])


def _king_post(rng):
    return ([(0, 0), (2, 0), (4, 0), (2, -1.6)], [(1, 4), (4, 3), (1, 2), (2, 3), (4, 2)], (1, 3),
            [(2, DOWN), (4, DOWN), (4, RIGHT)])


def _underslung(rng):
    return ([(0, 0), (2, 0), (4, 0), (2, 1.5)], [(1, 2), (2, 3), (1, 4), (4, 3), (2, 4)], (1, 3),
            [(2, DOWN), (4, DOWN)])


def _box(rng):
    diagonal = rng.choice([(1, 4), (2, 3)])
    return ([(0, 0), (2.4, 0), (0, -1.8), (2.4, -1.8)], [(1, 2), (3, 4), (1, 3), (2, 4), diagonal], (1, 2),
            [(3, RIGHT), (4, LEFT)])


def _overhang(rng):
    return ([(0, 0), (2, 0), (1, -1.5), (3, -1.5)], [(1, 2), (1, 3), (2, 3), (3, 4), (2, 4)], (1, 2),
            [(4, DOWN), (3, RIGHT), (3, DOWN)])


def _warren_two(rng):
    return ([(0, 0), (2, -1.5), (4, 0), (6, -1.5), (8, 0)],
            [(1, 2), (2, 3), (1, 3), (3, 4), (4, 5), (3, 5), (2, 4)], (1, 5),
            [(2, DOWN), (4, DOWN), (3, DOWN), (2, RIGHT)])


def _warren_three(rng):
    return ([(0, 0), (2, 0), (4, 0), (6, 0), (1, -1.5), (3, -1.5), (5, -1.5)],
            [(1, 2), (2, 3), (3, 4), (5, 6), (6, 7), (1, 5), (5, 2), (2, 6), (6, 3), (3, 7), (7, 4)], (1, 4),
            [(2, DOWN), (3, DOWN), (6, DOWN), (5, DOWN)])


def _two_panel(rng):
    diagonals = rng.choice([[(4, 2), (6, 2)], [(1, 5), (3, 5)], [(1, 5), (2, 6)]])
    return ([(0, 0), (2, 0), (4, 0), (0, -1.6), (2, -1.6), (4, -1.6)],
            [(1, 2), (2, 3), (4, 5), (5, 6), (1, 4), (2, 5), (3, 6), *diagonals], (1, 3),
            [(2, DOWN), (5, DOWN), (4, RIGHT)])


def _roof(rng):
    return ([(0, 0), (2, 0), (4, 0), (1, -1), (2, -2), (3, -1)],
            [(1, 4), (4, 5), (5, 6), (6, 3), (1, 2), (2, 3), (4, 2), (6, 2), (5, 2)], (1, 3),
            [(4, DOWN), (5, DOWN), (6, DOWN), (2, DOWN), (5, RIGHT)])


def _bridge(rng):
    diagonals = rng.choice([[(6, 3), (8, 3)], [(2, 7), (4, 7)]])
    return ([(0, 0), (1.5, 0), (3, 0), (4.5, 0), (6, 0), (1.5, -1.5), (3, -1.5), (4.5, -1.5)],
            [(1, 2), (2, 3), (3, 4), (4, 5), (6, 7), (7, 8), (1, 6), (8, 5),
             (2, 6), (3, 7), (4, 8), *diagonals], (1, 5),
            [(2, DOWN), (3, DOWN), (4, DOWN), (7, DOWN)])


def _crane(rng):
    return ([(0, 0), (2, 0), (4, 0), (1, -1.5), (3, -1.5)],
            [(1, 4), (4, 2), (1, 2), (4, 5), (2, 5), (2, 3), (5, 3)], (1, 2),
            [(3, DOWN), (5, DOWN), (4, DOWN)])


EASY = [_triangle, _king_post, _underslung, _box, _overhang]
HARD = [_warren_two, _warren_three, _two_panel, _roof, _bridge, _crane]


def pick_truss(difficulty: int, rng: random.Random):
    """Liefert (Knoten, Stäbe, (Festlager, Loslager), (Knoten, fx, fy))."""
    points, bars, (pin, roller), loads = rng.choice(EASY if difficulty <= 1 else HARD)(rng)
    node, (dx, dy) = rng.choice(loads)
    if rng.random() < 0.5:  # Spiegelbild
        width = max(x for x, _ in points)
        points = [(width - x, y) for x, y in points]
        dx = -dx
    if rng.random() < 0.5:  # Fest- und Loslager tauschen
        pin, roller = roller, pin
    value = rng.choice([8.0, 10.0, 12.0, 14.0])
    return points, bars, (pin, roller), (node, dx * value, dy * value)
