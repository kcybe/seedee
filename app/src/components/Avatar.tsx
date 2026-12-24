// The first letter of somebody's name, on a colour of their own.
export function Avatar({ name }: { name: string }) {
  const hue = [...name].reduce((h, c) => (h * 31 + c.codePointAt(0)!) % 360, 7);
  return <span className="avatar" aria-hidden="true" style={{ background: `oklch(.52 .11 ${hue})` }}>{[...name.trim()][0]?.toUpperCase() ?? '?'}</span>;
}
