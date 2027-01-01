import {
  boreOutline,
  cornerAngles,
  outerOutline,
  pointAt,
  type Outline,
} from "./spacer";
import type { Placed } from "./stl";

/*
 * Writes a STEP file (ISO 10303-21, AP214) by hand. A spacer only needs planes
 * and cylinders, so this avoids shipping a whole CAD kernel to the browser.
 * Round faces are true cylinders, not facets.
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
  face(surface: string, sameSense: boolean, outer: string, hole?: string) {
    const bounds = [this.add(`FACE_OUTER_BOUND('',${outer},.T.)`)];
    if (hole) bounds.push(this.add(`FACE_BOUND('',${hole},.T.)`));
    return this.add(
      `ADVANCED_FACE('',(${bounds.join(",")}),${surface},${sameSense ? ".T." : ".F."})`,
    );
  }
}

type Sleeve = {
  faces: string[];
  /** The edge loop at the bottom or top, counter-clockwise from above or not. */
  rim: (end: "bottom" | "top", counterClockwise: boolean) => string;
};

/** The upright faces of an outline pulled up from z = 0 to `height`. */
function sleeve(
  w: Writer,
  outline: Outline,
  { x, y }: { x: number; y: number },
  height: number,
  isHole: boolean,
): Sleeve {
  const up: Vec = [0, 0, 1];
  let bottom: string[];
  let top: string[];
  const faces: string[] = [];

  if (outline.points === 0) {
    const r = outline.inradius;
    const low = w.vertex([x + r, y, 0]);
    const high = w.vertex([x + r, y, height]);
    const circle = (vertex: string, z: number) =>
      w.add(
        `EDGE_CURVE('',${vertex},${vertex},${w.add(`CIRCLE('',${w.axes([x, y, z], up, [1, 0, 0])},${real(r)})`)},.T.)`,
      );
    bottom = [circle(low, 0)];
    top = [circle(high, height)];
    const seam = w.line(low, high, [x + r, y, 0], up);
    const surface = w.add(
      `CYLINDRICAL_SURFACE('',${w.axes([x, y, 0], up, [1, 0, 0])},${real(r)})`,
    );
    const loop = isHole
      ? w.loop([[seam, true], [top[0], true], [seam, false], [bottom[0], false]])
      : w.loop([[bottom[0], true], [seam, true], [top[0], false], [seam, false]]);
    faces.push(w.face(surface, !isHole, loop));
  } else {
    const corners = cornerAngles(outline).map((angle) => {
      const p = pointAt(outline, angle);
      return { x: p.x + x, y: p.y + y };
    });
    const count = corners.length;
    const low = corners.map((p) => w.vertex([p.x, p.y, 0]));
    const high = corners.map((p) => w.vertex([p.x, p.y, height]));
    const uprights = corners.map((p, i) => w.line(low[i], high[i], [p.x, p.y, 0], up));
    const along = corners.map((p, i): Vec => {
      const q = corners[(i + 1) % count];
      const size = Math.hypot(q.x - p.x, q.y - p.y);
      return [(q.x - p.x) / size, (q.y - p.y) / size, 0];
    });
    bottom = corners.map((p, i) => w.line(low[i], low[(i + 1) % count], [p.x, p.y, 0], along[i]));
    top = corners.map((p, i) => w.line(high[i], high[(i + 1) % count], [p.x, p.y, height], along[i]));
    corners.forEach((p, i) => {
      const next = (i + 1) % count;
      const [ax, ay] = along[i];
      const normal: Vec = isHole ? [-ay, ax, 0] : [ay, -ax, 0];
      const plane = w.add(`PLANE('',${w.axes([p.x, p.y, 0], normal, along[i])})`);
      const loop = isHole
        ? w.loop([[bottom[i], false], [uprights[i], true], [top[i], true], [uprights[next], false]])
        : w.loop([[bottom[i], true], [uprights[next], true], [top[i], false], [uprights[i], false]]);
      faces.push(w.face(plane, true, loop));
    });
  }

  return {
    faces,
    rim: (end, counterClockwise) => {
      const edges = end === "bottom" ? bottom : top;
      const ordered = counterClockwise ? edges : [...edges].reverse();
      return w.loop(ordered.map((edge) => [edge, counterClockwise]));
    },
  };
}

function solid(w: Writer, { spacer, x, y }: Placed, name: string) {
  const height = spacer.length;
  const outside = sleeve(w, outerOutline(spacer), { x, y }, height, false);
  const hole = sleeve(w, boreOutline(spacer), { x, y }, height, true);
  const cap = (z: number, end: "bottom" | "top") => {
    const facesUp = end === "top";
    const plane = w.add(
      `PLANE('',${w.axes([x, y, z], [0, 0, facesUp ? 1 : -1], [1, 0, 0])})`,
    );
    return w.face(plane, true, outside.rim(end, facesUp), hole.rim(end, !facesUp));
  };
  const faces = [
    ...outside.faces,
    ...hole.faces,
    cap(0, "bottom"),
    cap(height, "top"),
  ];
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
  const solids = parts.map((part, i) => solid(w, part, `Spacer ${i + 1}`));
  const representation = w.add(
    `ADVANCED_BREP_SHAPE_REPRESENTATION('',(${[origin, ...solids].join(",")}),${context})`,
  );
  w.add(`SHAPE_DEFINITION_REPRESENTATION(${shape},${representation})`);

  return [
    "ISO-10303-21;",
    "HEADER;",
    "FILE_DESCRIPTION(('3D printed spacers'),'2;1');",
    `FILE_NAME('${name}.step','${new Date().toISOString().slice(0, 19)}',(''),(''),'BearTools Spacer Maker','BearTools','');`,
    "FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));",
    "ENDSEC;",
    "DATA;",
    ...w.lines,
    "ENDSEC;",
    "END-ISO-10303-21;",
    "",
  ].join("\n");
}
