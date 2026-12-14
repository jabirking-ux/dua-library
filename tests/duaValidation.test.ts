import { ValidationError } from "../src/core/errors/AppError";
import type { DuaImage } from "../src/features/duas/types/dua";
import {
  isValidDuaSection,
  validateDuaInput,
} from "../src/features/duas/validation/duaValidation";

function makeImage(
  section: "dua" | "meaning" | "benefits",
  overrides: Partial<DuaImage> = {},
): DuaImage {
  return {
    id: "img_1",
    duaId: "dua_1",
    section,
    originalUri: "file:///dua_images/originals/test.jpg",
    thumbnailUri: "file:///dua_images/thumbnails/test.jpg",
    displayOrder: 0,
    mimeType: "image/jpeg",
    fileSizeBytes: 1024,
    width: 800,
    height: 600,
    checksumSha256: "abc123",
    createdAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("duaValidation", () => {
  describe("isValidDuaSection", () => {
    it("accepts valid sections", () => {
      expect(isValidDuaSection("dua")).toBe(true);
      expect(isValidDuaSection("meaning")).toBe(true);
      expect(isValidDuaSection("benefits")).toBe(true);
    });

    it("rejects invalid sections", () => {
      expect(isValidDuaSection("arabic")).toBe(false);
      expect(isValidDuaSection("transliteration")).toBe(false);
      expect(isValidDuaSection("")).toBe(false);
      expect(isValidDuaSection(null)).toBe(false);
    });
  });

  describe("validateDuaInput", () => {
    it("accepts a valid 3-section Dua input", () => {
      expect(() =>
        validateDuaInput({
          title: "Morning Dua",
          duaSection: { images: [makeImage("dua")] },
          meaningSection: {
            text: "In the name of Allah",
            images: [makeImage("meaning")],
          },
          benefitsSection: {
            text: "Protection throughout the day",
            images: [makeImage("benefits")],
          },
        }),
      ).not.toThrow();
    });

    it("requires a non-empty title", () => {
      expect(() =>
        validateDuaInput({
          title: "   ",
          duaSection: { images: [] },
          meaningSection: { text: "", images: [] },
          benefitsSection: { text: "", images: [] },
        }),
      ).toThrow(ValidationError);
    });

    it("rejects text, arabicText, or transliteration on Section 1 (The Dua)", () => {
      expect(() =>
        validateDuaInput({
          title: "Morning Dua",
          duaText: "Some text",
          duaSection: { images: [] },
          meaningSection: { text: "", images: [] },
          benefitsSection: { text: "", images: [] },
        }),
      ).toThrow(ValidationError);

      expect(() =>
        validateDuaInput({
          title: "Morning Dua",
          duaSection: { text: "Should not exist", images: [] },
          meaningSection: { text: "", images: [] },
          benefitsSection: { text: "", images: [] },
        }),
      ).toThrow(ValidationError);
    });

    it("rejects images whose section does not match their container section", () => {
      expect(() =>
        validateDuaInput({
          title: "Morning Dua",
          duaSection: { images: [makeImage("meaning")] },
          meaningSection: { text: "", images: [] },
          benefitsSection: { text: "", images: [] },
        }),
      ).toThrow(ValidationError);
    });
  });
});
