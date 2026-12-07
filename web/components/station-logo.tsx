import Image from "next/image";
import type { Station } from "../../src/catalog";
import type { StationLogo as Logo } from "@/lib/station-logo";
import { StationMark } from "./station-mark";

type LogoSize = "sm" | "md" | "lg" | "tuner";

const MARK_SIZES: Readonly<Record<LogoSize, "sm" | "md" | "lg">> = { sm: "sm", md: "md", lg: "lg", tuner: "md" };

interface StationLogoProps {
  logo: Logo | null;
  name: string;
  slug: string;
  kind: Station["kind"];
  musicStyle: string;
  size: LogoSize;
  /** The station name when nothing next to the logo says it; empty (decorative) otherwise. */
  alt?: string;
  /** Above the fold: load right away instead of lazily. */
  eager?: boolean;
}

/**
 * A station's own logo on a fixed-size plate, scaled to fit without cropping. Stations without
 * a validated logo get the generated station mark in the same box instead.
 */
export function StationLogo({ logo, name, slug, kind, musicStyle, size, alt = "", eager = false }: StationLogoProps) {
  if (!logo) {
    return (
      <span className={`station-logo station-logo--${size} station-logo--fallback`}>
        <StationMark name={name} slug={slug} kind={kind} musicStyle={musicStyle} size={MARK_SIZES[size]} />
      </span>
    );
  }
  return <LogoPlate logo={logo} size={size} alt={alt} eager={eager} />;
}

/** The logo on its plate, for callers with their own fallback (the receiver shows its code instead). */
export function LogoPlate({ logo, size, alt = "", eager = false }: { logo: Logo; size: LogoSize; alt?: string; eager?: boolean }) {
  return (
    <span className={`station-logo station-logo--${size}`} data-plate={logo.plate}>
      <Image
        className="station-logo__img"
        src={logo.src}
        alt={alt}
        width={Math.max(1, Math.round(logo.width))}
        height={Math.max(1, Math.round(logo.height))}
        unoptimized
        loading={eager ? "eager" : "lazy"}
        fetchPriority={eager ? "high" : undefined}
        decoding="async"
        draggable={false}
      />
    </span>
  );
}
