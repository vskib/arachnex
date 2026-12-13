/** A web of any size: `count` spokes, with rings that sag between them. */
export function web(cx: number, cy: number, radii: number[], count: number, sag = 0.1) {
  const at = (r: number, i: number) => {
    const a = ((i + 0.35) * 2 * Math.PI) / count
    return `${(cx + r * Math.cos(a)).toFixed(1)} ${(cy + r * Math.sin(a)).toFixed(1)}`
  }
  const ids = Array.from({ length: count }, (_, i) => i)
  const outer = radii[radii.length - 1]!
  return {
    spokes: ids.map((i) => `M${cx} ${cy}L${at(outer, i)}`),
    rings: radii.map(
      (r) => `M${at(r, 0)}${ids.map((i) => `Q${at(r * (1 - sag), i + 0.5)} ${at(r, i + 1)}`).join('')}`,
    ),
  }
}
