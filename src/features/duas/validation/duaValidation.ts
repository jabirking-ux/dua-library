import { ValidationError } from "../../../core/errors/AppError";
import type { DuaImage, DuaSectionType } from "../types/dua";

const VALID_SECTIONS: ReadonlySet<DuaSectionType> = new Set([
  "dua",
  "meaning",
  "benefits",
]);

export function isValidDuaSection(section: unknown): section is DuaSectionType {
  return (
    typeof section === "string" && VALID_SECTIONS.has(section as DuaSectionType)
  );
}

function validateSectionImages(
  images: unknown,
  expectedSection: DuaSectionType,
): void {
  if (!Array.isArray(images)) {
    throw new ValidationError(
      `Section "${expectedSection}" images must be an array`,
    );
  }

  for (let i = 0; i < images.length; i += 1) {
    const img = images[i] as Partial<DuaImage> | null | undefined;
    if (!img || typeof img !== "object") {
      throw new ValidationError(
        `Image at index ${i} in section "${expectedSection}" must be an object`,
      );
    }
    if (!isValidDuaSection(img.section) || img.section !== expectedSection) {
      throw new ValidationError(
        `Image at index ${i} has invalid section "${String(img.section)}"; expected "${expectedSection}"`,
      );
    }
    if (
      typeof img.originalUri !== "string" ||
      img.originalUri.trim().length === 0
    ) {
      throw new ValidationError(
        `Image at index ${i} in section "${expectedSection}" must have a valid originalUri`,
      );
    }
    if (
      typeof img.displayOrder !== "number" ||
      !Number.isFinite(img.displayOrder) ||
      img.displayOrder < 0
    ) {
      throw new ValidationError(
        `Image at index ${i} in section "${expectedSection}" must have a non-negative displayOrder`,
      );
    }
  }
}

export function validateDuaInput(input: unknown): void {
  if (!input || typeof input !== "object") {
    throw new ValidationError("Dua input must be an object");
  }

  const record = input as Record<string, unknown>;

  if (typeof record.title !== "string" || record.title.trim().length === 0) {
    throw new ValidationError("Dua title is required");
  }

  // Domain invariant: Section 1 (The Dua) is strictly images ONLY — never text, Arabic text, or transliteration.
  if (
    "duaText" in record ||
    "arabicText" in record ||
    "transliteration" in record
  ) {
    throw new ValidationError(
      "Section 1 (The Dua) cannot contain text, Arabic text, or transliteration",
    );
  }

  const duaSection = record.duaSection as Record<string, unknown> | undefined;
  if (!duaSection || typeof duaSection !== "object") {
    throw new ValidationError("duaSection is required");
  }
  if ("text" in duaSection && duaSection.text !== undefined) {
    throw new ValidationError(
      "Section 1 (The Dua) must not contain a text field",
    );
  }
  validateSectionImages(duaSection.images ?? [], "dua");

  const meaningSection = record.meaningSection as
    Record<string, unknown> | undefined;
  if (!meaningSection || typeof meaningSection !== "object") {
    throw new ValidationError("meaningSection is required");
  }
  if (
    meaningSection.text !== undefined &&
    typeof meaningSection.text !== "string"
  ) {
    throw new ValidationError("meaningSection.text must be a string");
  }
  validateSectionImages(meaningSection.images ?? [], "meaning");

  const benefitsSection = record.benefitsSection as
    Record<string, unknown> | undefined;
  if (!benefitsSection || typeof benefitsSection !== "object") {
    throw new ValidationError("benefitsSection is required");
  }
  if (
    benefitsSection.text !== undefined &&
    typeof benefitsSection.text !== "string"
  ) {
    throw new ValidationError("benefitsSection.text must be a string");
  }
  validateSectionImages(benefitsSection.images ?? [], "benefits");
}
