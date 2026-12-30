export const MoreIcon = () => (
  <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
    <circle cx="4" cy="10" r="1.8" />
    <circle cx="10" cy="10" r="1.8" />
    <circle cx="16" cy="10" r="1.8" />
  </svg>
);

/** What a card without a picture shows, by kind: a play button, or a sketch of a part. */
export function Face({ kind }: { kind: "video" | "onshape" }) {
  return (
    <div className="sw-face" data-kind={kind}>
      {kind === "video" ? (
        <svg width="76" height="76" viewBox="0 0 70 70" aria-hidden="true">
          <circle cx="35" cy="35" r="32" className="fill-(--toolbox-gold) stroke-(--toolbox-card)" strokeWidth="3" />
          <path d="M28 21l23 14-23 14z" className="fill-(--toolbox-navy)" />
        </svg>
      ) : (
        <svg
          viewBox="0 0 290 170"
          width="100%"
          height="170"
          strokeWidth="2.5"
          strokeLinejoin="round"
          className="fill-none stroke-(--sw-yes)"
          aria-hidden="true"
        >
          <path
            className="fill-[color-mix(in_srgb,var(--toolbox-blue)_85%,var(--sw-yes))]"
            d="M30 92 180 40l74 26-8 22-70 26-18-6L46 128z"
          />
          <path
            className="fill-[color-mix(in_srgb,var(--toolbox-blue)_70%,var(--toolbox-card))]"
            d="M30 92 180 40l74 26L104 118z"
          />
          <path d="M46 128l4-12 10 6 4-12 10 6 4-12 10 5 4-12 10 5 4-12 10 5" />
          <ellipse cx="150" cy="70" rx="15" ry="8" />
          <ellipse cx="205" cy="62" rx="10" ry="5" />
        </svg>
      )}
    </div>
  );
}
