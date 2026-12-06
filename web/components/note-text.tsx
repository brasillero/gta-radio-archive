import { formatDate } from "@/lib/format";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/**
 * Dates as the catalog writes them in prose: ISO ("2013-10-01"), or a long month name followed
 * by a day, a day and year, or a year ("December 2, 2008", "October 22", "June 2005").
 */
const DATE = new RegExp(`\\b(\\d{4}-\\d{2}-\\d{2}|(?:${MONTHS.join("|")}) (?:\\d{1,2}(?:, \\d{4})?|\\d{4}))\\b`);

/** "Dec 2, 2008" from "December 2, 2008"; ISO dates through the site's date format. */
function shortDate(text: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return formatDate(text);
  const [month = "", ...rest] = text.split(" ");
  return [month.slice(0, 3), ...rest].join(" ");
}

/**
 * Note text from the catalog with every date in the site's short style ("Oct 1, 2013",
 * "Dec 2, 2008", "Oct 22"), each kept on one line. The catalog text itself is unchanged.
 */
export function NoteText({ text }: { text: string }) {
  return (
    <>
      {text.split(DATE).map((part, index) =>
        index % 2 === 1 ? (
          <span key={index} className="nowrap">
            {shortDate(part)}
          </span>
        ) : (
          part
        ),
      )}
    </>
  );
}
