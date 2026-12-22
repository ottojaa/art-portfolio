// The artwork form's rules from the design's settings table: frame kinds with their default widths, the mat as a
// width (0 for none), glass and mat only with a frame, and the ranges she is told about next to the field.
import { describe, expect, it } from "vitest";
import { checkValues, frameWidthFor, inputFromValues, KNOWN_MEDIA, valuesFromInput } from "@/components/cms/editor/form-values";
import { artworkInput } from "@/lib/artworks/input";

const base = () => valuesFromInput(artworkInput.parse({ title: "Testi", widthCm: 50, heightCm: 40 }));

describe("artwork form", () => {
  it("offers the media of the settings table", () => {
    expect(KNOWN_MEDIA).toEqual(["akryyli", "öljy", "vesiväri", "guassi", "hiili", "tussi", "pastelli", "lyijykynä", "hiekkapaperi", "sekatekniikka"]);
  });

  it("starts a frame at its kind's width, and keeps a width she typed herself", () => {
    const values = base();
    expect(frameWidthFor("puu", values)).toBe("3");
    expect(frameWidthFor("musta", { ...values, frameWidthCm: "3" })).toBe("2,5");
    expect(frameWidthFor("valkoinen", { ...values, frameWidthCm: "4" })).toBe("4");
  });

  it("sends glass, mat and frame width only with a frame", () => {
    const unframed = inputFromValues({ ...base(), frame: "", frameWidthCm: "3", glazing: "lasi", matWidthCm: "5" });
    expect(artworkInput.parse(unframed)).toMatchObject({ frame: null, frameWidthCm: null, glazing: "ei", mat: false, matWidthCm: null });

    const framed = inputFromValues({ ...base(), frame: "puu", frameWidthCm: "3", glazing: "lasi", matWidthCm: "5" });
    expect(artworkInput.parse(framed)).toMatchObject({ frame: "puu", frameWidthCm: 3, glazing: "lasi", mat: true, matWidthCm: 5 });
  });

  it("reads a mat of 0 cm as no mat, and shows a saved mat as its width", () => {
    const none = artworkInput.parse(inputFromValues({ ...base(), frame: "musta", frameWidthCm: "2,5", matWidthCm: "0" }));
    expect(none).toMatchObject({ mat: false, matWidthCm: null });
    expect(valuesFromInput(none).matWidthCm).toBe("0");
    const withMat = artworkInput.parse(inputFromValues({ ...base(), frame: "musta", frameWidthCm: "2,5", matWidthCm: "7,5" }));
    expect(valuesFromInput(withMat).matWidthCm).toBe("7,5");
  });

  it("explains the frame and mat ranges next to the field", () => {
    const framed = { ...base(), frame: "puu" };
    expect(checkValues({ ...framed, frameWidthCm: "0,2" }).frameWidthCm).toMatch(/0,5–15/);
    expect(checkValues({ ...framed, frameWidthCm: "16" }).frameWidthCm).toMatch(/0,5–15/);
    expect(checkValues({ ...framed, frameWidthCm: "15" }).frameWidthCm).toBeUndefined();
    expect(checkValues({ ...framed, matWidthCm: "21" }).matWidthCm).toMatch(/0–20/);
    expect(checkValues({ ...framed, matWidthCm: "0" }).matWidthCm).toBeUndefined();
    expect(checkValues({ ...framed, matWidthCm: "paljon" }).matWidthCm).toMatch(/numeroina/);
    // Without a frame they are not sent, so they are not checked either.
    expect(checkValues({ ...base(), frame: "", frameWidthCm: "99" })).toEqual({});
  });
});
