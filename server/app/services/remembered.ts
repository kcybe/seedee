// The same few thousand names are compared over and over, and what a name comes down to never changes. So it is worked
// out once. When there are too many it begins again, which costs no more than not remembering would.
export function remembered(f: (s: string) => string, most = 30_000) {
  const had = new Map<string, string>()
  return (s: string) => {
    let v = had.get(s)
    if (v === undefined) { if (had.size >= most) had.clear(); had.set(s, v = f(s)) }
    return v
  }
}
