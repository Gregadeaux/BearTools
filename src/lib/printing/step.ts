import { isCircle, reach, type Placed, type Point, type Profile } from "./solid";

/*
 * Writes a STEP file (ISO 10303-21, AP214) by hand. These parts only need
 * planes, cylinders and cones, so this avoids shipping a whole CAD kernel to the
 * browser. Round faces are true cylinders and cones, not facets.
 */

type Vec = [number, number, number];

/** STEP real numbers must contain a decimal point. */
function real(value: number) {
  const text = value.toFixed(9).replace(/0+$/, "");
  return text === "-0." ? "0." : text;
}

class Writer {
  lines: string[] = [];
  add(entity: string) {
    this.lines.push(`#${this.lines.length + 1}=${entity};`);
    return `#${this.lines.length}`;
  }
  point(p: Vec) {
    return this.add(`CARTESIAN_POINT('',(${p.map(real).join(",")}))`);
  }
  direction(d: Vec) {
    return this.add(`DIRECTION('',(${d.map(real).join(",")}))`);
  }
  axes(origin: Vec, z: Vec, x: Vec) {
    return this.add(
      `AXIS2_PLACEMENT_3D('',${this.point(origin)},${this.direction(z)},${this.direction(x)})`,
    );
  }
  vertex(p: Vec) {
    return this.add(`VERTEX_POINT('',${this.point(p)})`);
  }
  line(from: string, to: string, origin: Vec, along: Vec) {
    const vector = this.add(`VECTOR('',${this.direction(along)},1.)`);
    const line = this.add(`LINE('',${this.point(origin)},${vector})`);
    return this.add(`EDGE_CURVE('',${from},${to},${line},.T.)`);
  }
  loop(edges: [edge: string, forward: boolean][]) {
    const uses = edges.map(([edge, forward]) =>
      this.add(`ORIENTED_EDGE('',*,*,${edge},${forward ? ".T." : ".F."})`),
    );
    return this.add(`EDGE_LOOP('',(${uses.join(",")}))`);
  }
  face(surface: string, sameSense: boolean, outer: string, holes: string[] = []) {
    const bounds = [this.add(`FACE_OUTER_BOUND('',${outer},.T.)`)];
    for (const hole of holes) bounds.push(this.add(`FACE_BOUND('',${hole},.T.)`));
    return this.add(
      `ADVANCED_FACE('',(${bounds.join(",")}),${surface},${sameSense ? ".T." : ".F."})`,
    );
  }
}

/** A profile at one height, written out. Every edge goes counter-clockwise. */
type Rim = { profile: Profile; z: number; starts: Point[]; vertices: string[]; edges: string[] };

const UP: Vec = [0, 0, 1];

function rim(w: Writer, profile: Profile, z: number, at: Point): Rim {
  const circle = (x: number, y: number, r: number) =>
    w.add(`CIRCLE('',${w.axes([x, y, z], UP, [1, 0, 0])},${real(r)})`);
  if (isCircle(profile)) {
    const start = { x: at.x + profile.radius, y: at.y };
    const vertex = w.vertex([start.x, start.y, z]);
    const edge = w.add(
      `EDGE_CURVE('',${vertex},${vertex},${circle(at.x, at.y, profile.radius)},.T.)`,
    );
    return { profile, z, starts: [start], vertices: [vertex], edges: [edge] };
  }
  const starts = profile.edges.map(({ from }) => ({ x: from.x + at.x, y: from.y + at.y }));
  const vertices = starts.map((p) => w.vertex([p.x, p.y, z]));
  const edges = profile.edges.map(({ arc }, i) => {
    const next = (i + 1) % starts.length;
    if (!arc) {
      return w.line(vertices[i], vertices[next], [starts[i].x, starts[i].y, z], along(starts, i));
    }
    const curve = circle(arc.x + at.x, arc.y + at.y, arc.r);
    return w.add(
      `EDGE_CURVE('',${vertices[i]},${vertices[next]},${curve},${arc.ccw ? ".T." : ".F."})`,
    );
  });
  return { profile, z, starts, vertices, edges };
}

/** The direction from one corner to the next. */
function along(points: Point[], i: number): Vec {
  const p = points[i];
  const q = points[(i + 1) % points.length];
  const size = Math.hypot(q.x - p.x, q.y - p.y);
  return [(q.x - p.x) / size, (q.y - p.y) / size, 0];
}

function loop(w: Writer, { edges }: Rim, counterClockwise: boolean) {
  const ordered = counterClockwise ? edges : [...edges].reverse();
  return w.loop(ordered.map((edge) => [edge, counterClockwise]));
}

/** The faces from one rim to another. Going up they look outward, going down inward. */
function wall(w: Writer, a: Rim, b: Rim, at: Point): string[] {
  const up = b.z > a.z;
  const sides = a.starts.map((p, i) => {
    const q = b.starts[i];
    const size = Math.hypot(q.x - p.x, q.y - p.y, b.z - a.z);
    return w.line(a.vertices[i], b.vertices[i], [p.x, p.y, a.z], [
      (q.x - p.x) / size,
      (q.y - p.y) / size,
      (b.z - a.z) / size,
    ]);
  });
  return a.edges.map((edge, i) => {
    const bounds = w.loop([
      [edge, true],
      [sides[(i + 1) % sides.length], true],
      [b.edges[i], false],
      [sides[i], false],
    ]);
    const { profile } = a;
    if (!isCircle(profile)) {
      const { arc } = profile.edges[i];
      if (arc) {
        const axes = w.axes([arc.x + at.x, arc.y + at.y, a.z], UP, [1, 0, 0]);
        return w.face(
          w.add(`CYLINDRICAL_SURFACE('',${axes},${real(arc.r)})`),
          arc.ccw === up,
          bounds,
        );
      }
      const [x, y] = along(a.starts, i);
      const normal: Vec = up ? [y, -x, 0] : [-y, x, 0];
      const { x: px, y: py } = a.starts[i];
      return w.face(
        w.add(`PLANE('',${w.axes([px, py, a.z], normal, [x, y, 0])})`),
        true,
        bounds,
      );
    }
    const top = b.profile;
    if (isCircle(top) && top.radius !== profile.radius) {
      // A cone is given from its narrow end, along the way it widens.
      const grows = top.radius > profile.radius;
      const narrow = grows ? a : b;
      const axes = w.axes([at.x, at.y, narrow.z], [0, 0, grows === up ? 1 : -1], [1, 0, 0]);
      const angle = Math.atan(Math.abs(top.radius - profile.radius) / Math.abs(b.z - a.z));
      const radius = Math.min(top.radius, profile.radius);
      return w.face(
        w.add(`CONICAL_SURFACE('',${axes},${real(radius)},${real(angle)})`),
        up,
        bounds,
      );
    }
    const axes = w.axes([at.x, at.y, a.z], UP, [1, 0, 0]);
    return w.face(w.add(`CYLINDRICAL_SURFACE('',${axes},${real(profile.radius)})`), up, bounds);
  });
}

function flat(w: Writer, outer: Rim, holes: Rim[], up: boolean, at: Point) {
  const plane = w.add(`PLANE('',${w.axes([at.x, at.y, outer.z], [0, 0, up ? 1 : -1], [1, 0, 0])})`);
  return w.face(plane, true, loop(w, outer, up), holes.map((hole) => loop(w, hole, !up)));
}

function solidBrep(w: Writer, { solid, x, y }: Placed, name: string) {
  const at = { x, y };
  const { rings, engraving, through } = solid;
  const rims = rings.map((ring) => rim(w, ring.profile, ring.z, at));
  const tubes = (through?.centres ?? []).map((centre) => {
    const axis = { x: x + centre.x, y: y + centre.y };
    const profile = { radius: through?.radius ?? 0 };
    const top = rim(w, profile, rings[through?.ring ?? 0].z, axis);
    const bottom = rim(w, profile, rings[0].z, axis);
    return { top, bottom, faces: wall(w, top, bottom, axis) };
  });
  const faces = rims.flatMap((a, i) => {
    const b = rims[(i + 1) % rims.length];
    if (a.z !== b.z) return wall(w, a, b, at);
    // Going inward the face looks up, going outward it looks down.
    const up = reach(a.profile) > reach(b.profile);
    const cut: string[] = [];
    const holes = [up ? b : a];
    if (i === 0) holes.push(...tubes.map((tube) => tube.bottom));
    if (i === through?.ring) holes.push(...tubes.map((tube) => tube.top));
    if (engraving?.ring === i) {
      const floor = a.z - engraving.depth;
      const traced = (points: Point[], z: number) =>
        rim(w, { edges: points.map((from) => ({ from })) }, z, at);
      for (const { outline, islands } of engraving.shapes) {
        const edge = traced(outline, a.z);
        const bottom = traced(outline, floor);
        const islandBottoms = islands.map((island) => traced(island, floor));
        holes.push(edge);
        cut.push(...wall(w, edge, bottom, at), flat(w, bottom, islandBottoms, true, at));
        islands.forEach((island, k) => {
          const top = traced(island, a.z);
          cut.push(...wall(w, islandBottoms[k], top, at), flat(w, top, [], true, at));
        });
      }
    }
    return [flat(w, up ? a : b, holes, up, at), ...cut];
  });
  faces.push(...tubes.flatMap((tube) => tube.faces));
  const shell = w.add(`CLOSED_SHELL('',(${faces.join(",")}))`);
  return w.add(`MANIFOLD_SOLID_BREP('${name}',${shell})`);
}

/** A STEP file, in millimetres, with one solid per part. `name` must be plain ASCII. */
export function buildStep(parts: Placed[], name: string): string {
  const w = new Writer();
  const app = w.add(
    "APPLICATION_CONTEXT('core data for automotive mechanical design processes')",
  );
  w.add(
    `APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',2000,${app})`,
  );
  const productContext = w.add(`PRODUCT_CONTEXT('',${app},'mechanical')`);
  const product = w.add(`PRODUCT('${name}','${name}','',(${productContext}))`);
  w.add(`PRODUCT_RELATED_PRODUCT_CATEGORY('part',$,(${product}))`);
  const formation = w.add(`PRODUCT_DEFINITION_FORMATION('','',${product})`);
  const definitionContext = w.add(
    `PRODUCT_DEFINITION_CONTEXT('part definition',${app},'design')`,
  );
  const definition = w.add(
    `PRODUCT_DEFINITION('design','',${formation},${definitionContext})`,
  );
  const shape = w.add(`PRODUCT_DEFINITION_SHAPE('','',${definition})`);

  const mm = w.add("(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT(.MILLI.,.METRE.))");
  const rad = w.add("(NAMED_UNIT(*)PLANE_ANGLE_UNIT()SI_UNIT($,.RADIAN.))");
  const sr = w.add("(NAMED_UNIT(*)SI_UNIT($,.STERADIAN.)SOLID_ANGLE_UNIT())");
  const precision = w.add(
    `UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-06),${mm},'distance_accuracy_value','')`,
  );
  const context = w.add(
    `(GEOMETRIC_REPRESENTATION_CONTEXT(3)GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((${precision}))GLOBAL_UNIT_ASSIGNED_CONTEXT((${mm},${rad},${sr}))REPRESENTATION_CONTEXT('',''))`,
  );

  const origin = w.axes([0, 0, 0], [0, 0, 1], [1, 0, 0]);
  const solids = parts.map((part, i) => solidBrep(w, part, `Part ${i + 1}`));
  const representation = w.add(
    `ADVANCED_BREP_SHAPE_REPRESENTATION('',(${[origin, ...solids].join(",")}),${context})`,
  );
  w.add(`SHAPE_DEFINITION_REPRESENTATION(${shape},${representation})`);

  return [
    "ISO-10303-21;",
    "HEADER;",
    "FILE_DESCRIPTION(('3D printed parts'),'2;1');",
    `FILE_NAME('${name}.step','${new Date().toISOString().slice(0, 19)}',(''),(''),'BearTools','BearTools','');`,
    "FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));",
    "ENDSEC;",
    "DATA;",
    ...w.lines,
    "ENDSEC;",
    "END-ISO-10303-21;",
    "",
  ].join("\n");
}
