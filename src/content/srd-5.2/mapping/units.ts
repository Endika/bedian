/** The Spanish SRD uses metres and kilograms: 5 ft = 1.5 m and 1 lb = 0.5 kg. */
export const feetToMeters = (feet: number): number => (feet * 3) / 10;

export const poundsToKilograms = (pounds: number): number => pounds / 2;
