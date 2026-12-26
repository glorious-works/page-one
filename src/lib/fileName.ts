/** The file name to suggest for a script: its title, minus characters Drive or ChromeOS reject. */
export function fileNameFor(title: string, extension: "fountain" | "pdf"): string {
  const safe = title
    .replace(/[\\/:*?"<>|\p{Cc}]+/gu, " ")
    .replace(/\s+/g, " ")
    .replace(/^[.\s]+|[.\s]+$/g, "");
  return `${safe || "My script"}.${extension}`;
}
