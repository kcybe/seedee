// The picture of somebody, over the first letter of their name on a colour of their own, which shows until the picture is there or if there is none.
import { Arriving } from './discs';

export function Avatar({ name, picture }: { name: string; picture?: string | null }) {
  const hue = [...name].reduce((h, c) => (h * 31 + c.codePointAt(0)!) % 360, 7);
  return <span className="avatar" aria-hidden="true" style={{ background: `oklch(.52 .11 ${hue})` }}>{[...name.trim()][0]?.toUpperCase() ?? '?'}{picture && <Arriving key={picture} src={picture} now />}</span>;
}
