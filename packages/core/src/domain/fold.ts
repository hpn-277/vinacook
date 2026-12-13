/** Lowercase without Vietnamese marks, for search: "Phường Bến Thành" -> "phuong ben thanh", "Đông" -> "dong". */
export function fold(s: string): string {
  return s.normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/đ/gi, "d").toLowerCase().trim();
}

/** Every word of the query starts a word of `text` or sits inside it, marks ignored: "ben th" finds "Phường Bến Thành". */
export function matches(text: string, query: string): boolean {
  const hay = fold(text);
  return fold(query).split(/\s+/).every((w) => hay.includes(w));
}
