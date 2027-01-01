import { arcSpan, isCircle, reach, type Profile, type Solid } from "@/lib/printing/solid";

const round = (value: number) => Number(value.toFixed(3));

function circlePath(radius: number, x = 0, y = 0) {
  const r = round(radius);
  return `M${round(x + r)} ${round(y)}a${r} ${r} 0 1 1 ${-2 * r} 0a${r} ${r} 0 1 1 ${2 * r} 0Z`;
}

/** Every hole through the part: the one in the middle and any around it. */
export function holesPath({ rings, through }: Solid) {
  const around = through?.centres.map(({ x, y }) => circlePath(through.radius, x, y)) ?? [];
  return profilePath(rings[0].profile) + around.join("");
}

/** A profile as an SVG path, in mm with y pointing up. */
export function profilePath(profile: Profile) {
  if (isCircle(profile)) return circlePath(profile.radius);
  const { edges } = profile;
  const sides = edges.map(({ from, arc }, i) => {
    const to = edges[(i + 1) % edges.length].from;
    const end = `${round(to.x)} ${round(to.y)}`;
    if (!arc) return `L${end}`;
    const large = Math.abs(arcSpan(arc, from, to).turn) > Math.PI ? 1 : 0;
    return `A${round(arc.r)} ${round(arc.r)} 0 ${large} ${arc.ccw ? 1 : 0} ${end}`;
  });
  return `M${round(edges[0].from.x)} ${round(edges[0].from.y)}${sides.join("")}Z`;
}

/** A part from above. Draw `body` with fillRule="evenodd", and `lines` as outlines on top. */
export function topView(solid: Solid) {
  const { rings } = solid;
  const profiles = [...new Set(rings.map((ring) => ring.profile))];
  const widest = profiles.reduce((a, b) => (reach(b) > reach(a) + 1e-9 ? b : a));
  const hole = rings[0].profile;
  const inside = profiles.filter(
    (profile) => profile !== hole && reach(profile) < reach(widest) - 0.5,
  );
  return {
    body: profilePath(widest) + holesPath(solid),
    lines: inside.map(profilePath).join(""),
  };
}
