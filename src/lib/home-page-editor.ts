import { MAX_TEXT_BLOCKS, type HomeSection } from "./home-page";

/** Swaps a section with the next shown section above or below it. Hidden-by-flag sections stay put. */
export function moveSection(
  sections: readonly HomeSection[],
  id: string,
  direction: "up" | "down",
  isShown: (section: HomeSection) => boolean,
): HomeSection[] {
  const shown = sections.filter(isShown);
  const from = shown.findIndex((section) => section.id === id);
  const to = direction === "up" ? from - 1 : from + 1;
  const source = shown[from];
  const target = shown[to];
  if (!source || !target) return [...sections];
  return sections.map((section) =>
    section.id === source.id ? target : section.id === target.id ? source : section,
  );
}

export function canAddTextBlock(sections: readonly HomeSection[]): boolean {
  return sections.filter((section) => section.kind === "text").length < MAX_TEXT_BLOCKS;
}

/** Adds an empty text block at the end. It returns the same list at the limit. */
export function addTextBlock(sections: readonly HomeSection[], id: string): HomeSection[] {
  if (!canAddTextBlock(sections)) return [...sections];
  return [...sections, { id, kind: "text", visible: true, heading: "", body: "" }];
}

export function removeTextBlock(sections: readonly HomeSection[], id: string): HomeSection[] {
  return sections.filter((section) => !(section.kind === "text" && section.id === id));
}

export function replaceSection(sections: readonly HomeSection[], next: HomeSection): HomeSection[] {
  return sections.map((section) => (section.id === next.id ? next : section));
}
