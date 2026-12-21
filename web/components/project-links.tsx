import Image from "next/image";
import { Icon } from "./icon";

export function ProjectLinks() {
  return (
    <>
      <a
        className="button button--quiet support-link"
        href="https://buymeacoffee.com/brasillero"
        target="_blank"
        rel="external noreferrer"
        aria-label="Buy me a coffee"
        title="Buy me a coffee"
      >
        <Icon name="coffee" />
        <span>Buy me a coffee</span>
      </a>
      <a
        className="github-link"
        href="https://github.com/brasillero/gta-radio-archive"
        target="_blank"
        rel="external noreferrer"
        aria-label="View source on GitHub"
        title="View source on GitHub"
      >
        <Image src="/github.svg" width={24} height={24} alt="" unoptimized />
      </a>
    </>
  );
}
