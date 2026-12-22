import { promises as fs } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { artOnStage, CEILING_CM, CENTRE_CM, fitRoom, layout, propOnStage, stageHeight, type Size } from "@/lib/room/layout";
import {
  centroid,
  clampView,
  containScale,
  coverScale,
  homography,
  initialView,
  inQuad,
  isHeic,
  paintingPixels,
  guessPixelsPerCm,
  pixelsPerCm,
  project,
  rectQuad,
  scaleQuad,
  wallLight,
  workingSize,
  zoomView,
  type Quad,
  type Samples
} from "@/lib/room/own-wall";
import { PROPS, ROOM_PROPS, ROOM_SET_PROPS, type RoomProp } from "@/lib/room/props";
import { DEFAULT_ROOM, parseRoom, propsOf, roomFor, setOf, toggleProp, withSet } from "@/lib/room/settings";
import { pageWallFor, tone, wallHex } from "@/lib/room/walls";

// Every combination of props, as a visitor can switch them on one by one.
const ALL_SUBSETS: RoomProp[][] = Array.from({ length: 1 << ROOM_PROPS.length }, (_, m) => ROOM_PROPS.filter((_, i) => m & (1 << i)));
const SIZES = [20, 35, 48, 74, 100, 131, 160, 200, 250];
const SCREENS = [
  { w: 390, vh: 844 },
  { w: 760, vh: 1024 },
  { w: 1200, vh: 900 },
  { w: 1440, vh: 900 }
];

function* cases() {
  for (const w of SIZES) for (const h of SIZES) for (const props of ALL_SUBSETS) for (const turned of [false, true]) yield { outer: { w, h }, props, turned };
}

describe("the room's layout", () => {
  it("never hangs the painting behind the TV or the lamp", () => {
    for (const { outer, props, turned } of cases()) {
      const L = layout(outer, props, turned), a = L.art;
      for (const item of L.items.filter((i) => i.key === "tv" || i.key === "lamppu")) {
        const p = PROPS[item.key].dims;
        const overlapsAlong = a.cx - a.w / 2 < item.cx + p.w / 2 && a.cx + a.w / 2 > item.cx - p.w / 2;
        expect(overlapsAlong && a.bottom < p.h, `${outer.w}×${outer.h} ${props.join()} ${turned}: behind ${item.key}`).toBe(false);
      }
    }
  });

  it("keeps the painting whole inside the stage, on a phone and on a desktop", () => {
    for (const { outer, props, turned } of cases()) {
      for (const screen of SCREENS) {
        const F = fitRoom(layout(outer, props, turned), screen.w, screen.vh);
        const box = artOnStage(F);
        const where = `${outer.w}×${outer.h} ${props.join()} ${turned} at ${screen.w}`;
        expect(box.left, where).toBeGreaterThanOrEqual(-0.5);
        expect(box.left + box.width, where).toBeLessThanOrEqual(screen.w + 0.5);
        expect(box.top, where).toBeGreaterThanOrEqual(-0.5);
        expect(box.top + box.height, where).toBeLessThanOrEqual(F.stageHeight + 0.5);
      }
    }
  });

  it("hangs every size from 20 cm to 250 cm: centred at 150 cm, its top under 250 cm when it fits", () => {
    for (const w of SIZES) {
      for (const h of SIZES) {
        const L = layout({ w, h }, [], false);
        expect(L.art.w).toBe(w);
        expect(L.art.h).toBe(h);
        const centre = L.art.bottom + h / 2;
        if (h <= 2 * (CENTRE_CM - 40) && CENTRE_CM + h / 2 <= CEILING_CM) expect(centre).toBeCloseTo(CENTRE_CM);
        if (h <= CEILING_CM - 40) expect(L.art.bottom + h).toBeLessThanOrEqual(CEILING_CM + 1e-9);
        expect(L.art.bottom).toBeGreaterThanOrEqual(40);
        // the wall always reaches above the painting
        expect(L.top).toBeGreaterThan(L.art.bottom + h);
      }
    }
  });

  it("hangs the painting over the sofa only when it fits there: 20 cm above the back, at most 60 cm wider", () => {
    const sofa = PROPS.sohva.dims;
    // a tall one sits 20 cm above the back; a small one still hangs centred at 150 cm
    expect(layout({ w: 100, h: 100 }, ["sohva"], false).art).toMatchObject({ over: true, bottom: sofa.h + 20 });
    expect(layout({ w: 100, h: 70 }, ["sohva"], false).art).toMatchObject({ over: true, bottom: 150 - 35 });
    expect(layout({ w: sofa.w + 60, h: 70 }, ["sohva"], false).art.over).toBe(true);
    expect(layout({ w: sofa.w + 61, h: 70 }, ["sohva"], false).art.over).toBe(false);
    expect(layout({ w: 100, h: 250 - sofa.h - 20 + 1 }, ["sohva"], false).art.over).toBe(false);
    // the armchair is the anchor only without the sofa
    expect(layout({ w: 60, h: 50 }, ["nojatuoli", "sohva"], false).anchor).toBe("sohva");
    expect(layout({ w: 60, h: 50 }, ["nojatuoli"], false).anchor).toBe("nojatuoli");
  });

  it("turns a painting that hangs either way: its width and height swap", () => {
    const L = layout({ w: 120, h: 60 }, ROOM_SET_PROPS.olohuone, true);
    expect([L.art.w, L.art.h]).toEqual([60, 120]);
  });

  it("is at least 320 cm wide, with 45 cm of wall beyond what is in it", () => {
    for (const props of ALL_SUBSETS) {
      const L = layout({ w: 60, h: 50 }, props, false);
      expect(L.W).toBeGreaterThanOrEqual(320);
      const lefts = [...L.items.map((i) => i.cx - PROPS[i.key].dims.w / 2), L.art.cx - L.art.w / 2];
      expect(Math.min(...lefts)).toBeGreaterThanOrEqual(45 - 1e-9);
    }
  });

  it("keeps the stage one height whatever the set, so the page never jumps", () => {
    for (const screen of SCREENS) {
      const heights = new Set<number>();
      for (const props of ALL_SUBSETS) for (const w of [20, 74, 200]) heights.add(fitRoom(layout({ w, h: 62 }, props, false), screen.w, screen.vh).stageHeight);
      expect([...heights]).toEqual([stageHeight(screen.w, screen.vh)]);
    }
  });

  it("on a phone crops the room like a photo, but keeps every prop's inner half in view", () => {
    const F = fitRoom(layout({ w: 74, h: 62 }, ["sohva", "poyta", "kasvi", "tv", "lamppu"], false), 390, 844);
    expect(F.W * F.scale).toBeGreaterThan(390);
    for (const item of F.items) {
      const box = propOnStage(F, item), centre = box.left + (PROPS[item.key].origin.x / PROPS[item.key].K) * F.scale;
      expect(centre, item.key).toBeGreaterThanOrEqual(0);
      expect(centre, item.key).toBeLessThanOrEqual(390);
    }
    // a desktop shows the whole room
    expect(fitRoom(layout({ w: 74, h: 62 }, ROOM_SET_PROPS.olohuone, false), 1440, 900).offsetX).toBe(0);
  });

  it("keeps true size: one scale for the painting and every prop", () => {
    const F = fitRoom(layout({ w: 200, h: 99 }, ROOM_SET_PROPS.olohuone, false), 1440, 900);
    expect(artOnStage(F).width / F.scale).toBeCloseTo(200);
    const sofa = F.items.find((i) => i.key === "sohva")!;
    expect((propOnStage(F, sofa).width / F.scale) * PROPS.sohva.K).toBeCloseTo(PROPS.sohva.w);
  });
});

describe("the room's settings", () => {
  it("starts from the set's own props, and knows a set from its props", () => {
    expect(propsOf(DEFAULT_ROOM)).toEqual(["sohva", "kasvi", "poyta"]);
    expect(setOf(["kasvi", "tv"])).toBe("tv");
    expect(setOf(["tv"])).toBeNull();
    expect(setOf([])).toBe("tyhja");
  });

  it("switches a prop on its own and keeps the set", () => {
    const r = toggleProp(withSet(DEFAULT_ROOM, "tv"), "lamppu");
    expect(r).toEqual({ set: "tv", props: ["tv", "lamppu", "kasvi"], wall: "sivu" });
    expect(propsOf(toggleProp(r, "lamppu"))).toEqual(["tv", "kasvi"]);
  });

  it("reads back a stored room with the settings' schema: a field that doesn't fit falls back on its own", () => {
    expect(parseRoom({ set: "lukunurkka", props: null, wall: "#AABBCC" })).toEqual({ set: "lukunurkka", props: null, wall: "#AABBCC" });
    expect(parseRoom({ set: "tv", props: ["kasvi", "tv"], wall: "greige" })).toEqual({ set: "tv", props: ["tv", "kasvi"], wall: "greige" });
    expect(parseRoom({ set: "keittio", props: ["lamppu"], wall: "yo" })).toEqual({ set: "olohuone", props: ["lamppu"], wall: "yo" });
    expect(parseRoom({ set: "tv", props: ["sauna"], wall: "red" })).toEqual({ set: "tv", props: null, wall: "sivu" });
    expect(parseRoom("olohuone")).toBeNull();
    expect(parseRoom(null)).toBeNull();
  });

  it("uses the work's own room when she gave it one, else the site's", () => {
    const site = { set: "tv" as const, props: null, wall: "greige" };
    const own = { set: "tyhja" as const, props: null, wall: "yo" };
    expect(roomFor(site, null)).toBe(site);
    expect(roomFor(site, own)).toBe(own);
  });

  it("takes the page's own wall in each colour version", () => {
    const surface = { wall: "#2f4a4f", tint: null, band: "#c4562f" };
    expect(pageWallFor("huoneet", surface, "#c0392b")).toBe("#2f4a4f");
    expect(pageWallFor("valo", surface, "#c0392b")).toBe("#ecd3cb");
    expect(pageWallFor("valo", { ...surface, tint: "#1f2838" }, "#c0392b")).toBe("#d1d0cd");
    expect(pageWallFor("graafinen", surface, "#c0392b")).toBe("#f3f1ec");
  });

  it("paints the page's own wall, her walls, home colours and any colour", () => {
    expect(wallHex("sivu", "#123456")).toBe("#123456");
    expect(wallHex("yo", "#ffffff")).toBe("#1f2838");
    expect(wallHex("greige", "#ffffff")).toBe("#cbc2b3");
    expect(wallHex("#ABCDEF", "#ffffff")).toBe("#abcdef");
    expect(wallHex("tummanharmaa", "#ffffff")).toBe("#4b4c4e");
    expect(wallHex("#abc", "#123456")).toBe("#123456");
    expect(tone("#1f2838")).toBe("dark");
    expect(tone("#f2f0eb")).toBe("light");
  });
});

describe("the own-wall view's scale", () => {
  const photo: Size = { w: 1400, h: 1050 };

  it("measures pixels per cm from the line and the length typed, and guesses 3 m across without one", () => {
    const guess = guessPixelsPerCm(photo, { w: 74, h: 62 });
    expect(guess).toBeCloseTo(1400 / 300);
    expect(pixelsPerCm([667, 646], [742, 646], 15, guess)).toBeCloseTo(5);
    expect(pixelsPerCm([0, 0], [30, 40], 25, guess)).toBeCloseTo(2);
    expect(pixelsPerCm([0, 0], [30, 40], null, guess)).toBeCloseTo(1400 / 300);
    expect(pixelsPerCm([5, 5], [5, 5], 10, guess)).toBeCloseTo(1400 / 300);
  });

  it("guesses smaller when a big painting would cover more than half of what is shown", () => {
    // 200 x 99 cm at 3 m across would be two thirds of the photo
    expect(guessPixelsPerCm(photo, { w: 200, h: 99 })).toBeCloseTo((0.5 * 1400) / 200);
    // a phone shows a strip of a landscape photo: half of that strip
    const strip = { w: 600, h: 1050 };
    const ppc = guessPixelsPerCm(photo, { w: 200, h: 99 }, strip);
    expect(ppc * 200).toBeCloseTo(300);
    // a smaller one keeps its size against 3 m across the strip, so the two still differ
    expect(guessPixelsPerCm(photo, { w: 74, h: 62 }, strip) * 74).toBeCloseTo(148);
    // a tall painting is kept to half the height
    expect(guessPixelsPerCm(photo, { w: 60, h: 250 }) * 250).toBeCloseTo(525);
    // what is shown never counts as more than the photo
    expect(guessPixelsPerCm(photo, { w: 200, h: 99 }, { w: 5000, h: 5000 })).toBeCloseTo(guessPixelsPerCm(photo, { w: 200, h: 99 }));
  });

  it("draws the painting at its true outer size: twice the length typed, half the painting", () => {
    const at15 = paintingPixels({ w: 74, h: 62 }, pixelsPerCm([667, 646], [742, 646], 15, 1), false);
    const at30 = paintingPixels({ w: 74, h: 62 }, pixelsPerCm([667, 646], [742, 646], 30, 1), false);
    expect(at15).toEqual({ w: 370, h: 310 });
    expect(at30.w).toBeCloseTo(at15.w / 2);
    expect(paintingPixels({ w: 74, h: 62 }, 5, true)).toEqual({ w: 310, h: 370 });
  });

  it("keeps the painting's place and angle when the scale changes", () => {
    const q: Quad = [[100, 100], [300, 120], [310, 300], [90, 280]];
    const s = scaleQuad(q, 0.5);
    expect(centroid(s)).toEqual(centroid(q));
    expect(s[1][0] - s[0][0]).toBeCloseTo((q[1][0] - q[0][0]) / 2);
  });

  it("maps the painting's corners exactly onto the four points (perspective)", () => {
    const q: Quad = [[120, 80], [520, 140], [500, 460], [100, 400]];
    const m = homography(400, 300, q);
    const corners: [number, number][] = [[0, 0], [400, 0], [400, 300], [0, 300]];
    corners.forEach((c, i) => {
      const [x, y] = project(m, c);
      expect(x).toBeCloseTo(q[i]![0], 6);
      expect(y).toBeCloseTo(q[i]![1], 6);
    });
    // an upright rectangle is a plain translate and scale
    const r = homography(100, 50, rectQuad([200, 100], { w: 200, h: 100 }));
    expect([r[0], r[5], r[12], r[13], r[3], r[7]].map((x) => x! + 0)).toEqual([2, 2, 100, 50, 0, 0]);
  });

  it("knows a point inside the painting", () => {
    const q = rectQuad([50, 50], { w: 20, h: 10 });
    expect(inQuad(q, [50, 50])).toBe(true);
    expect(inQuad(q, [61, 50])).toBe(false);
  });

  it("works on a 50 MP photo at no more than 2560 px on its long edge", () => {
    expect(workingSize({ w: 8660, h: 5774 })).toEqual({ w: 2560, h: 1707 });
    expect(workingSize({ w: 5774, h: 8660 })).toEqual({ w: 1707, h: 2560 });
    expect(workingSize({ w: 1400, h: 1050 })).toEqual({ w: 1400, h: 1050 });
  });

  it("matches the light: a wall in shade darkens the painting, a white wall leaves it", () => {
    const wall = (rgb: [number, number, number]): Samples => {
      const w = 100, h = 100, data = new Uint8ClampedArray(w * h * 4);
      for (let i = 0; i < w * h; i++) data.set([...rgb, 255], i * 4);
      return { data, w, h, k: 0.1 };
    };
    const q = rectQuad([500, 500], { w: 200, h: 200 });
    expect(wallLight(wall([240, 240, 240]), 240, q)!.brightness).toBeCloseTo(1.02);
    expect(wallLight(wall([120, 120, 120]), 240, q)!.brightness).toBeCloseTo(0.53);
    const warm = wallLight(wall([240, 200, 160]), 240, q)!;
    expect(warm.tint[0]).toBeCloseTo(1);
    expect(warm.tint[2]).toBeLessThan(warm.tint[1]);
  });

  it("fills a phone's upright stage with a landscape photo, and never pans past the photo", () => {
    const stage: Size = { w: 390, h: 560 };
    const v = initialView({ w: 2560, h: 1707 }, stage, [1280, 700]);
    expect(v.scale).toBeGreaterThan(containScale({ w: 2560, h: 1707 }, stage) * 1.5);
    expect(v.scale).toBeLessThanOrEqual(coverScale({ w: 2560, h: 1707 }, stage) + 1e-9);
    expect(v.x).toBeLessThanOrEqual(0);
    expect(v.x + 2560 * v.scale).toBeGreaterThanOrEqual(stage.w - 1e-9);
    // a photo that suits the stage shows whole
    const whole = initialView({ w: 1707, h: 2560 }, stage, [850, 1280]);
    expect(whole.scale).toBeCloseTo(containScale({ w: 1707, h: 2560 }, stage));
    // panned far off, it comes back to the edge
    expect(clampView({ scale: v.scale, x: 500, y: 0 }, { w: 2560, h: 1707 }, stage).x).toBe(0);
    // zooming keeps the point under the fingers still
    const z = zoomView(whole, whole.scale * 2, [200, 300], { w: 1707, h: 2560 }, stage);
    expect((200 - z.x) / z.scale).toBeCloseTo((200 - whole.x) / whole.scale);
  });

  it("recognises a HEIC file the browser may not open", () => {
    expect(isHeic({ type: "image/heic", name: "x" })).toBe(true);
    expect(isHeic({ type: "", name: "IMG_0001.HEIC" })).toBe(true);
    expect(isHeic({ type: "image/jpeg", name: "a.jpg" })).toBe(false);
  });
});

describe("the own-wall photo stays in the browser", () => {
  it("has no way to send or keep it: no network or storage API in the view's code", async () => {
    const files = ["components/room/own-wall.tsx", "lib/room/own-wall.ts", "lib/room/demo-photo.ts"];
    const forbidden = /\b(fetch|XMLHttpRequest|sendBeacon|WebSocket|EventSource|FormData|localStorage|sessionStorage|indexedDB|caches|navigator\.storage|serviceWorker|postMessage|toBlob|toDataURL)\b/;
    for (const file of files) {
      const source = await fs.readFile(path.join(process.cwd(), file), "utf8");
      expect(source.match(forbidden)?.[0] ?? null, file).toBeNull();
    }
  });
});

describe("the own-wall painting at the photo's edge", () => {
  it("may be cut off there, but its centre stays on the photo", async () => {
    const { moveQuadWithin } = await import("@/lib/room/own-wall");
    const q = rectQuad([500, 400], { w: 300, h: 200 });
    expect(centroid(moveQuadWithin(q, 5000, -5000, { w: 1400, h: 1050 }))).toEqual([1400, 0]);
    expect(centroid(moveQuadWithin(q, 10, 20, { w: 1400, h: 1050 }))).toEqual([510, 420]);
  });
});

describe("the painting's picture in the room", () => {
  it("asks for no more width than the painting can take on the stage", async () => {
    const { roomPictureSizes } = await import("@/lib/room/layout");
    expect(roomPictureSizes({ w: 74, h: 62 })).toBe("(max-width: 760px) 56vw, 41vw");
    expect(roomPictureSizes({ w: 99, h: 200 })).toBe("(max-width: 760px) 77vw, 63vw");
  });
});
