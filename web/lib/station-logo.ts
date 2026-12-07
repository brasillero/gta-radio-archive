/** Which plate a logo sits on: pale behind dark artwork, dark behind light artwork. */
export type LogoPlate = "light" | "dark";

/** A self-hosted station logo (see scripts/fetch-logos.mjs). Width and height are intrinsic pixels or viewBox units. */
export interface StationLogo {
  src: string;
  width: number;
  height: number;
  plate: LogoPlate;
}

export function isLogoPlate(value: unknown): value is LogoPlate {
  return value === "light" || value === "dark";
}

const LOGO_SRC = /^\/station-logos\/[a-z0-9-]+\/[a-z0-9-]+\.(?:png|svg)$/;

/** Validates a logo read from JSON (the generated manifest or the search index). */
export function isStationLogo(value: unknown): value is StationLogo {
  return (
    typeof value === "object" &&
    value !== null &&
    "src" in value &&
    typeof value.src === "string" &&
    LOGO_SRC.test(value.src) &&
    "width" in value &&
    typeof value.width === "number" &&
    value.width > 0 &&
    "height" in value &&
    typeof value.height === "number" &&
    value.height > 0 &&
    "plate" in value &&
    isLogoPlate(value.plate)
  );
}
