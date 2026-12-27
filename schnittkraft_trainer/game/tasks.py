from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path

from schnittkraft_trainer.mechanics.internal_forces import internal_forces_at
from schnittkraft_trainer.mechanics.sign_convention import SignConvention
from schnittkraft_trainer.mechanics.solver import solve_support_reactions
from schnittkraft_trainer.model.structure import Beam


@dataclass(frozen=True)
class BeamTask:
    """A playable beam exercise.

    The task owns learning metadata and the beam definition. It does not know
    anything about terminal input, scoring screens, or a future GUI.
    """

    task_id: str
    title: str
    description: str
    goal: str
    level: int
    points: int
    section_x: float
    beam: Beam

    def to_dict(self) -> dict[str, object]:
        return {
            "task_id": self.task_id,
            "title": self.title,
            "description": self.description,
            "goal": self.goal,
            "level": self.level,
            "points": self.points,
            "section_x": self.section_x,
            "beam": self.beam.to_dict(),
        }

    @classmethod
    def from_dict(cls, data: dict[str, object]) -> "BeamTask":
        beam_data = data["beam"]
        if not isinstance(beam_data, dict):
            raise ValueError("Task beam must be an object.")

        return cls(
            task_id=str(data["task_id"]),
            title=str(data["title"]),
            description=str(data.get("description", "")),
            goal=str(data.get("goal", "")),
            level=int(data.get("level", 1)),
            points=int(data.get("points", 10)),
            section_x=float(data["section_x"]),
            beam=Beam.from_dict(beam_data),
        )


def load_task(path: Path) -> BeamTask:
    with path.open("r", encoding="utf-8") as file:
        data = json.load(file)
    return BeamTask.from_dict(data)


def save_task(task: BeamTask, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as file:
        json.dump(task.to_dict(), file, indent=2)
        file.write("\n")


def expected_answers(task: BeamTask, convention: SignConvention) -> dict[str, float]:
    reactions = solve_support_reactions(task.beam)
    forces = internal_forces_at(
        task.beam,
        x=task.section_x,
        convention=convention,
        reactions=reactions,
    )
    return {
        "Ay": reactions.ay,
        "By": reactions.by,
        "Q": forces.shear_force,
        "M": forces.bending_moment,
    }
