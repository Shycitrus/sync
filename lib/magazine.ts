import type { Graduate, MagazinePage } from "@/lib/types";

export function isMagazinePage(value: unknown): value is MagazinePage {
  if (!value || typeof value !== "object") return false;
  const page = value as MagazinePage;
  if (typeof page.id !== "string" || page.id.length === 0) return false;
  if (page.kind === "capa") {
    return typeof page.title === "string" && typeof page.subtitle === "string" && typeof page.line === "string";
  }
  if (page.kind === "texto") {
    return typeof page.title === "string" && typeof page.body === "string";
  }
  if (page.kind === "foto") {
    return typeof page.photoId === "string" && typeof page.caption === "string";
  }
  return false;
}

export function coverDraft(
  graduate: Pick<Graduate, "name" | "course" | "className" | "institution"> | null,
): MagazinePage {
  const subtitle = [graduate?.course, graduate?.className].filter(Boolean).join(" · ");
  return {
    id: "capa",
    kind: "capa",
    title: graduate?.name ?? "",
    subtitle,
    line: graduate?.institution ?? "",
  };
}
