"""Prüft die nachgebauten Prüfungssysteme unabhängig vom Löser.

1. Gleichgewicht: jeder Knoten und jeder Stab wird mit den berechneten
   Schnittgrössen freigeschnitten. Bei statisch bestimmten Systemen ist die
   Lösung damit eindeutig bestätigt.
2. Prüfungswerte: das gesuchte Resultat muss unter den Antwortoptionen des
   Aufgabenblatts vorkommen. Der Buchstabe steht jeweils dabei. Für die Prüfung
   vom 07.02.2020 ist die Lösung bekannt (Typ 0, immer A).

Einheiten: l = 1, F = P = q = H = M0 = 1. Achsen wie im Kurs: x rechts, y unten,
z in die Ebene.
"""
import json
import math
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

from tools.build_static import fixture_to_payload, solve_with_python

FIXTURES = {
    f["id"]: f
    for f in json.loads((ROOT / "schnittkraft_trainer/data/exam_fixtures.json").read_text(encoding="utf-8"))
}
W2 = math.sqrt(2)


def solve(fid):
    kind, payload = fixture_to_payload(FIXTURES[fid])
    result = solve_with_python(kind, payload)
    assert result is not None, f"{fid}: nicht lösbar"
    bars = {}
    for bid, f in result["bar_forces"].items():
        if not isinstance(f, dict):  # ideales Fachwerk: nur N
            f = {"N_start": f, "N_end": f, "Q_start": 0, "Q_end": 0, "M_start": 0, "M_end": 0}
        # Kurs-Konvention: M_z = -M_fem
        bars[bid] = {**f, "M_start": -f["M_start"], "M_end": -f["M_end"]}
    return bars, result["reactions"]


# (Fixture, Frage, Option, Grösse, Prüfungswert). Grösse: "stab.X_start" (mit
# Vorzeichen), "|stab.X_start|" oder "|rx:K|" (Betrag), "rx:K" (Reaktion auf das
# System, + in Achsenrichtung).
EXAM_VALUES = [
    ("bp-2018w-b", "B1", "2", "ry:D", -1 / 2),  # Druck: Lager stösst nach oben
    ("bp-2018w-b", "B3", "5", "BC.M_end", -1 / 2),
    ("bp-2018w-b", "B3", "5", "BC.M_start", 0),
    ("bp-2018s-c-system-i", "C4", "G", "EB.N_start", -3 / 4),
    ("bp-2018s-c-system-iii", "C2", "C", "|AB.M_start|", 1),
    ("bp-2019s-b", "B1", "H", "|rx:E|", 1),
    ("bp-2019s-b-lf1", "B3", "E", "rx:E", 0),
    ("bp-2019s-c-system-ii", "C1", "C", "CD.M_start", 1),
    ("bp-2019s-c-system-i", "C4", "C", "|ry:C|", 3 / 2),
    ("bp-2019w-c-system-ii", "C1", "B", "|mz:D|", 1 / 2),
    ("bp-2019w-c-system-iii", "C2", "E", "|mz:D|", 1),
    ("bp-2019w-c-system-i", "C3", "D", "|mz:A|", 5 / 16),
    ("bp-2020w-b-lf0", "B1", "A (Lösung)", "|ry:E|", 1),
    ("bp-2020w-b-lf0", "B2", "A (Lösung)", "|mz:A|", 1),
    ("bp-2020w-b-lf1", "B3", "A (Lösung)", "ry:E", 0),
    ("bp-2020w-c-system-ii", "C1", "A (Lösung)", "CD.M_start", -1),
    ("bp-2020w-c-system-ii", "C1", "A (Lösung)", "CD.M_end", 1),
    ("bp-2020w-c-system-i", "C4", "A (Lösung)", "|ry:C|", 1 / 4),
    ("bp-2020s-b-lf1", "B3", "H", "|mz:E|", 1 / 2),
    ("bp-2020s-c-system-ii", "C1", "G", "CD.M_start", 1 / 2),
    ("bp-2020s-c-system-ii", "C2", "A", "|BC.Q_end|", 1),
    ("bp-2020s-c-system-i", "C4", "H", "|ry:A|", 7 / 16),
    ("bp-2021w-c-system-iii", "C2", "C", "|mz:A|", 1),
    ("bp-2021s-c-system-ii", "C1", "C", "AB.N_start", 1 / W2),
    ("bp-2021s-c-system-iii", "C2", "E", "|AB.M_end|", 1),
    ("bp-2022w-c-system-ii", "C1", "G", "AB.M_end", -1),
    ("bp-2022w-c-system-ii", "C1", "G", "AB.M_start", 0),
    ("bp-2022w-c-system-iii", "C2", "E", "|AB.M_end|", 1),
    ("bp-2022s-c-system-ii", "C1", "E", "ry:A", -1 / 2),
    ("bp-2023w-c-system-iii", "C1", "C", "AB.M_end", 1 / W2),
    ("bp-2024w-b", "B1", "G", "ry:A", 1),  # Zug: Lager zieht nach unten
    ("bp-2024w-b", "B2", "G", "rx:C", 0),
    ("bp-2024w-b", "B3", "A", "|BD.M_start|", 1),
    ("bp-2024w-c-system-iii", "C1", "F", "rx:B", -1),
    ("bp-2024s-b-lf0", "B1", "B", "ry:F", -3),
    ("bp-2024s-b-lf0", "B2", "C", "BD.M_mid", 0),
    ("bp-2024s-b-lf1", "B3", "G", "ry:F", -1),
    ("bp-2025w-b", "B1", "A", "|rx:E|", 1 / 2),
    ("bp-2025w-b", "B2", "D", "DE.N_start", -1),
    ("bp-2025w-b", "B3", "E", "CD.M_mid", 1 / 8),
    ("bp-2025w-c-system-ii", "C1", "C", "BA.N_start", -1 / W2),
    ("bp-2025s-b", "B1", "B", "rx:E", 0),
    ("bp-2025s-b", "B2", "D", "DE.N_start", -1),
    ("bp-2025s-b", "B4-Hinweis", "-", "BC.M_start", -2),
    ("bp-2025s-b", "B4-Hinweis", "-", "BC.M_end", -1),
    ("bp-2025s-c-system-ii", "C1", "G", "AB.Q_start", 1 / W2),
    ("bp-2025s-c-system-ii", "C2", "C", "AB.M_start", 3 / W2),
    ("bp-2025s-c-system-i", "C4", "E", "|rx:D|", 3 / 7 * 13 / (3 * W2)),
]


def quantity(fid, spec):
    bars, reactions = solve(fid)
    name = spec.strip("|")
    if ":" in name:
        value = reactions[name]
    else:
        bid, key = name.split(".")
        if key == "M_mid":
            fix = FIXTURES[fid]
            q = sum(ld["q"] for ld in fix["loads"] if ld["kind"] == "distributed" and ld["bar"] == bid)
            bar = next(b for b in fix["bars"] if b["id"] == bid)
            a, b = fix["nodes"][bar["from"]], fix["nodes"][bar["to"]]
            length = math.hypot(b["x"] - a["x"], b["y"] - a["y"])
            value = (bars[bid]["M_start"] + bars[bid]["M_end"]) / 2 - q * length**2 / 8
        else:
            value = bars[bid][key]
    return abs(value) if spec.startswith("|") else value


class ExamFixturesTest(unittest.TestCase):
    def test_values_match_exam_options(self):
        for fid, question, option, spec, expected in EXAM_VALUES:
            with self.subTest(fixture=fid, frage=question, option=option):
                # Unbestimmte Systeme: die Prüfung rechnet mit EA = unendlich,
                # der Löser mit EA = 1000 EI/l². Das macht unter 1 % aus.
                self.assertAlmostEqual(quantity(fid, spec), expected, delta=0.01)

    def test_equilibrium(self):
        for fid, fix in FIXTURES.items():
            with self.subTest(fixture=fid):
                self._check_equilibrium(fix)

    def _check_equilibrium(self, fix):
        bars, reactions = solve(fix["id"])
        q_of = {ld["bar"]: ld["q"] for ld in fix["loads"] if ld["kind"] == "distributed"}
        total = {n: [0.0, 0.0, 0.0] for n in fix["nodes"]}
        released = {(r["bar"], r["node"]) for r in fix.get("releases", [])}
        degree = {n: sum(n in (b["from"], b["to"]) for b in fix["bars"]) for n in fix["nodes"]}

        for ld in fix["loads"]:
            if ld["kind"] == "point":
                total[ld["node"]][0] += ld["fx"]
                total[ld["node"]][1] += ld["fy"]
            elif ld["kind"] == "moment":
                total[ld["node"]][2] += ld["mz"]
        for key, value in reactions.items():
            axis, node = key.split(":")
            total[node][("rx", "ry", "mz").index(axis)] += value

        for bar in fix["bars"]:
            a, b = fix["nodes"][bar["from"]], fix["nodes"][bar["to"]]
            dx, dy = b["x"] - a["x"], b["y"] - a["y"]
            length = math.hypot(dx, dy)
            ux, uy = dx / length, dy / length
            f, q = bars[bar["id"]], q_of.get(bar["id"], 0)
            # Stab freigeschnitten
            self.assertAlmostEqual(f["N_end"], f["N_start"], delta=1e-3)
            self.assertAlmostEqual(f["Q_end"] - f["Q_start"] + q * length, 0, delta=1e-3)
            self.assertAlmostEqual(
                f["M_end"] - f["M_start"] + f["Q_end"] * length + q * length**2 / 2, 0, delta=1e-3)
            for node, end, sign in ((bar["from"], "start", 1), (bar["to"], "end", -1)):
                n, s, m = f[f"N_{end}"], f[f"Q_{end}"], f[f"M_{end}"]
                total[node][0] += sign * (n * ux - s * uy)
                total[node][1] += sign * (n * uy + s * ux)
                total[node][2] += sign * m
                hinged = degree[node] > 1 and node not in (fix.get("welds") or [])
                if hinged or (bar["id"], node) in released:
                    self.assertAlmostEqual(m, 0, delta=1e-3, msg=f"Moment im Gelenk {node}")
        for node, (fx, fy, mz) in total.items():
            for value in (fx, fy, mz):
                self.assertAlmostEqual(value, 0, delta=1e-3, msg=f"Knoten {node}")

    def test_geometry_conventions(self):
        for fid, fix in FIXTURES.items():
            with self.subTest(fixture=fid):
                xs = [n["x"] for n in fix["nodes"].values()]
                ys = [n["y"] for n in fix["nodes"].values()]
                self.assertEqual((min(xs), min(ys)), (0, 0))
                self.assertGreaterEqual(fix["bbox"]["w"], max(xs))
                self.assertGreaterEqual(fix["bbox"]["h"], max(ys))
                # Das Frontend dreht Stäbe mit falscher Richtung um; q bliebe
                # dabei stehen. Belastete Stäbe müssen deshalb schon stimmen.
                for ld in fix["loads"]:
                    if ld["kind"] == "distributed":
                        bar = next(b for b in fix["bars"] if b["id"] == ld["bar"])
                        a, b = fix["nodes"][bar["from"]], fix["nodes"][bar["to"]]
                        self.assertTrue((b["x"], b["y"]) > (a["x"], a["y"]))


if __name__ == "__main__":
    unittest.main()
