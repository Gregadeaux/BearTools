import {
  boreOutline,
  cornerAngles,
  outerOutline,
  pointAt,
  type Outline,
  type Spacer,
} from "../_lib/spacer";

const round = (value: number) => Number(value.toFixed(3));

function path(outline: Outline) {
  if (outline.points === 0) {
    const r = round(outline.inradius);
    return `M${r} 0A${r} ${r} 0 1 1 ${-r} 0A${r} ${r} 0 1 1 ${r} 0Z`;
  }
  const corners = cornerAngles(outline).map((angle) => {
    const { x, y } = pointAt(outline, angle);
    return `${round(x)} ${round(y)}`;
  });
  return `M${corners.join("L")}Z`;
}

/** The spacer from the top as one SVG path, in mm. Draw it with fillRule="evenodd". */
export function spacerPath(spacer: Spacer) {
  return path(outerOutline(spacer)) + path(boreOutline(spacer));
}
