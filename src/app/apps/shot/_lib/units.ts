// The physics runs in SI units; people type inches, feet and pounds. Multiply by
// one of these to go to SI, divide to come back.

/** Metres in an inch. */
export const INCH = 0.0254;
/** Metres in a foot. */
export const FOOT = 0.3048;
/** Kilograms in a pound. */
export const POUND = 0.45359237;
/** Radians in a degree. */
export const DEGREE = Math.PI / 180;
/** rad/s in one RPM. */
export const RPM = (2 * Math.PI) / 60;
/** Newtons in a pound of force. */
export const POUND_FORCE = 4.4482216;
