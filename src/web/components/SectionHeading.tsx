export function SectionHeading({ text, reveal = false }: { text: string; reveal?: boolean }) {
  return <h2 data-reveal={reveal ? "0" : undefined}>{text}</h2>;
}
