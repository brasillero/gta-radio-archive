import { formatDate } from "@/lib/format";

const ISO_DATE = /\b(\d{4}-\d{2}-\d{2})\b/;

/**
 * Note text from the catalog, with ISO dates ("2013-10-01") shown in the site's date style
 * ("Oct 1, 2013") as unbreakable `time` elements. The catalog text itself is unchanged.
 */
export function NoteText({ text }: { text: string }) {
  return (
    <>
      {text.split(ISO_DATE).map((part, index) =>
        index % 2 === 1 ? (
          <time key={index} dateTime={part} className="nowrap">
            {formatDate(part)}
          </time>
        ) : (
          part
        ),
      )}
    </>
  );
}
