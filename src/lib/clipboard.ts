// Copy text. The website uses the browser's clipboard; clipboard.native.ts uses iOS's.
export async function copyText(text: string) {
  await navigator.clipboard.writeText(text);
}
