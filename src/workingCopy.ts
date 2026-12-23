// A textarea reports LF even for an imported CRLF document. Keep unchanged
// byte ranges intact and give new lines the document's first line ending.
export function workingCopy(previous: string, value: string) {
  if (!previous.includes("\r")) return value;
  const normalized = previous.replace(/\r\n?/g, "\n");
  let prefix = 0;
  while (prefix < value.length && value[prefix] === normalized[prefix])
    prefix++;
  let suffix = 0;
  while (
    suffix < Math.min(value.length, normalized.length) - prefix &&
    value[value.length - suffix - 1] ===
      normalized[normalized.length - suffix - 1]
  )
    suffix++;
  function offset(index: number) {
    let raw = 0;
    for (let i = 0; i < index; i++) {
      if (previous[raw] === "\r" && previous[raw + 1] === "\n") raw++;
      raw++;
    }
    return raw;
  }
  const eol = previous.match(/\r\n?|\n/)![0];
  return (
    previous.slice(0, offset(prefix)) +
    value.slice(prefix, value.length - suffix).replaceAll("\n", eol) +
    previous.slice(offset(normalized.length - suffix))
  );
}
