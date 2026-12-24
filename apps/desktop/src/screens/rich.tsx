/**
 * Models answer with headings and lists; those two are shown as such, everything else as plain
 * text. What the model wrote is only ever text here, never markup.
 */
export function Rich({ text }: { text: string }) {
  const blocks: { list: boolean; lines: { heading: boolean; text: string }[] }[] = [];
  let apart = true;
  for (const line of text.trim().split("\n")) {
    if (!line.trim()) {
      apart = true;
      continue;
    }
    const item = /^[-*] (.*)/.exec(line);
    const heading = /^#+ (.*)/.exec(line);
    const last = blocks[blocks.length - 1];
    const words = { heading: !!heading, text: item?.[1] ?? heading?.[1] ?? line };
    if (item && last?.list && !apart) last.lines.push(words);
    else blocks.push({ list: !!item, lines: [words] });
    apart = false;
  }

  return blocks.map(({ list, lines }, i) => {
    if (list) {
      return (
        // biome-ignore lint/suspicious/noArrayIndexKey: parts of one text never move
        <ul key={i}>
          {lines.map((l, k) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: parts of one text never move
            <li key={k}>{l.text}</li>
          ))}
        </ul>
      );
    }
    const [{ heading, text: words }] = lines;
    const Tag = heading ? "h3" : "p";
    // biome-ignore lint/suspicious/noArrayIndexKey: parts of one text never move
    return <Tag key={i}>{words}</Tag>;
  });
}
