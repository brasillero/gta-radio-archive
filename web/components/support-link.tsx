import { Icon } from "./icon";

export function SupportLink() {
  return (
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
  );
}
