/** Technical ceiling for one essay, far above any realistic word limit. */
export const ESSAY_MAX_CHARS = 30_000;

export function countWords(text: string) {
  return text.match(/[\p{L}\p{N}]+(?:[-'’][\p{L}\p{N}]+)*/gu)?.length ?? 0;
}
