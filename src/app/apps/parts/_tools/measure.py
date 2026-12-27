"""Measures STEP files so the catalog can say what is in them.

    python measure.py data/parts/cad data/parts/import/measured.json

Needs `pip install build123d`. Files already in the output are skipped. All lengths are
inches, along the file's own axes.
"""

import json
import math
import multiprocessing as mp
import os
import sys

IN = 25.4
LIMIT = 600  # seconds for one file


def measure(path):
    from build123d import GeomType, import_step

    shape = import_step(path)
    box = shape.bounding_box()
    solids = shape.solids()
    result = {
        "min": [round(v / IN, 4) for v in (box.min.X, box.min.Y, box.min.Z)],
        "max": [round(v / IN, 4) for v in (box.max.X, box.max.Y, box.max.Z)],
        "solids": len(solids),
        "valid": bool(shape.is_valid() if callable(shape.is_valid) else shape.is_valid),
    }
    if len(solids) != 1:
        return result

    # Round holes: cylinder faces that point at their own axis, joined when they share one.
    found = {}
    for face in shape.faces().filter_by(GeomType.CYLINDER):
        axis = face.axis_of_rotation
        radius = face.radius
        if axis is None or not radius:
            continue
        point = face.position_at(0.5, 0.5)
        along = (point - axis.position).dot(axis.direction)
        center = axis.position + axis.direction * along
        if face.normal_at(point).dot(center - point) <= 0:
            continue  # the outside of a boss or a rounded edge
        d = axis.direction
        sign = next((1 if v > 0 else -1 for v in (d.X, d.Y, d.Z) if abs(v) > 1e-4), 1)
        d = d * sign
        foot = axis.position - d * axis.position.dot(d)
        ends = [(v.center() - axis.position).dot(axis.direction) for v in face.vertices()]
        length = (max(ends) - min(ends)) if ends else 0
        key = tuple(round(v, 2) + 0.0 for v in (d.X, d.Y, d.Z, foot.X, foot.Y, foot.Z, radius))
        turn = face.area / (2 * math.pi * radius * length) if length > 1e-6 else 1
        found[key] = found.get(key, 0) + turn
    groups = {}
    for (dx, dy, dz, x, y, z, radius), turn in found.items():
        if turn < 0.95:
            continue  # a rounded inside corner, not a hole
        name = next((n for n, v in zip("XYZ", (dx, dy, dz)) if abs(v) > 0.999), "angled")
        groups.setdefault((round(2 * radius / IN, 4), name), []).append(
            [round(v / IN, 4) + 0.0 for v in (x, y, z)]
        )
    result["holes"] = [
        {"diameter": d, "axis": a, "count": len(at), "at": sorted(at)[:12]}
        for (d, a), at in sorted(groups.items(), key=lambda g: -len(g[1]))
    ]
    return result


def worker(path, queue):
    try:
        queue.put(measure(path))
    except Exception as error:  # a file that can't be read is a result, not a crash
        queue.put({"error": f"{type(error).__name__}: {error}"[:200]})


def one(path):
    context = mp.get_context("spawn")
    queue = context.Queue()
    process = context.Process(target=worker, args=(path, queue))
    process.start()
    try:
        return queue.get(timeout=LIMIT)
    except Exception:
        return {"error": f"took longer than {LIMIT} seconds"}
    finally:
        process.kill()


def main(folder, output):
    from concurrent.futures import ThreadPoolExecutor, as_completed

    done = json.load(open(output)) if os.path.exists(output) else {}
    names = [n for n in sorted(os.listdir(folder)) if n.lower().endswith((".step", ".stp")) and n not in done]
    with ThreadPoolExecutor(3) as pool:
        jobs = {pool.submit(one, os.path.join(folder, name)): name for name in names}
        for job in as_completed(jobs):
            done[jobs[job]] = job.result()
            with open(output + ".new", "w") as file:
                json.dump(done, file, indent=1, sort_keys=True)
            os.replace(output + ".new", output)
    print(f"{len(names)} measured, {sum('error' in v for v in done.values())} of {len(done)} unreadable")


if __name__ == "__main__":
    main(*sys.argv[1:3])
