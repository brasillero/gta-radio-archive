"use client";

import { useRef, useState } from "react";
import type { RadioTrack } from "@/lib/radio";
import { absoluteUrl } from "@/lib/seo";
import { Icon } from "./icon";

interface ShareTarget {
  name: string;
  href: string;
  track?: RadioTrack;
}

export function ShareRadio({ name, href, track }: ShareTarget) {
  const dialog = useRef<HTMLDialogElement>(null);
  // Keep the selected track stable if playback advances while the dialog is open.
  const [target, setTarget] = useState<ShareTarget | null>(null);
  const [result, setResult] = useState<{ message: string; manualUrl?: string } | null>(null);

  function open() {
    setResult(null);
    setTarget({ name, href, track });
    dialog.current?.showModal();
  }

  async function copy(path: string, label: string) {
    const url = absoluteUrl(path);
    try {
      await navigator.clipboard.writeText(url);
      setResult({ message: `${label} link copied` });
    } catch {
      setResult({ message: "Select and copy the link below.", manualUrl: url });
    }
  }

  const selectedTrack = target?.track;
  return (
    <>
      <button type="button" title="Share" aria-label="Share" aria-haspopup="dialog" onClick={open}>
        <Icon name="share" size={21} />
      </button>
      <dialog className="share-radio" ref={dialog} aria-label="Share" onClose={() => setTarget(null)}>
        <form method="dialog">
          <h2 className="section-title">Share</h2>
          <button aria-label="Close"><Icon name="close" /></button>
        </form>
        {target && (
          <>
            <button type="button" className="share-radio__link" onClick={() => copy(target.href, "Station")}>
              <Icon name="radio" size={24} />
              <span>Copy station link<small>{target.name}</small></span>
              <Icon name="copy" />
            </button>
            {selectedTrack && (
              <button type="button" className="share-radio__link" onClick={() => copy(`${target.href}#${selectedTrack.id}`, "Track")}>
                <Icon name="list" size={24} />
                <span>Copy track link<small>{selectedTrack.title} · {selectedTrack.artist}</small></span>
                <Icon name="copy" />
              </button>
            )}
          </>
        )}
        <p role="status">{result?.message}</p>
        {result?.manualUrl && (
          <input aria-label="Link to copy" readOnly value={result.manualUrl} onFocus={(event) => event.target.select()} />
        )}
      </dialog>
    </>
  );
}
