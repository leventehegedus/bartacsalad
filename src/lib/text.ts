/** Short preview of a long text: at most `max` characters, then "…". */
export const excerpt = (text: string, max = 160) =>
  text.length > max ? `${text.slice(0, max).trimEnd()}…` : text
