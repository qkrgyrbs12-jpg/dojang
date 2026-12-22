const MAP: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s: unknown) => String(s).replace(/[&<>"']/g, (c) => MAP[c]!);

export class Raw { readonly s: string; constructor(s: string) { this.s = s; } }

/** 넣은 값은 전부 이스케이프한다. 이미 만든 조각(Raw)과 그 배열만 그대로 넣는다. */
export function html(t: TemplateStringsArray, ...v: unknown[]): Raw {
  const put = (x: unknown): string => x instanceof Raw ? x.s : Array.isArray(x) ? x.map(put).join('') : x === null || x === undefined || x === false ? '' : esc(x);
  return new Raw(t.reduce((a, p, i) => a + p + (i < v.length ? put(v[i]) : ''), ''));
}
