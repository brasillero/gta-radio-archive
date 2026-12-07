export type GameArtFormat = "jpg" | "png" | "webp";

export interface GameArt {
  src: string;
  src960: string;
  format: GameArtFormat;
  format960: GameArtFormat;
  width: number;
  height: number;
  width960: number;
  height960: number;
  objectPosition: string;
  alt: string;
}

function isFormat(value: unknown): value is GameArtFormat {
  return value === "jpg" || value === "png" || value === "webp";
}

function isPositiveNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

export function isGameArt(value: unknown): value is GameArt {
  if (typeof value !== "object" || value === null) return false;
  const src: unknown = Reflect.get(value, "src");
  const src960: unknown = Reflect.get(value, "src960");
  const format: unknown = Reflect.get(value, "format");
  const format960: unknown = Reflect.get(value, "format960");
  const width: unknown = Reflect.get(value, "width");
  const height: unknown = Reflect.get(value, "height");
  const width960: unknown = Reflect.get(value, "width960");
  const height960: unknown = Reflect.get(value, "height960");
  const objectPosition: unknown = Reflect.get(value, "objectPosition");
  const alt: unknown = Reflect.get(value, "alt");
  return (
    typeof src === "string" &&
    src.startsWith("/game-art/") &&
    typeof src960 === "string" &&
    src960.startsWith("/game-art/") &&
    isFormat(format) &&
    isFormat(format960) &&
    isPositiveNumber(width) &&
    isPositiveNumber(height) &&
    isPositiveNumber(width960) &&
    isPositiveNumber(height960) &&
    typeof objectPosition === "string" &&
    objectPosition.length > 0 &&
    typeof alt === "string"
  );
}
