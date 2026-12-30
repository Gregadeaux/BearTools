import Image from "next/image";

/** A picture from this site. The real size isn't known, so the shape of the drawing pad stands in until it loads. */
export const Picture = ({ src, alt, className }: { src: string; alt: string; className?: string }) => (
  <Image src={src} alt={alt} width={960} height={630} unoptimized draggable={false} className={className} loading="eager" />
);
