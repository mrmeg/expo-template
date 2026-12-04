import { resolveGlassRender, type GlassRenderInput } from "../Glass";

const base: GlassRenderInput = {
  os: "web",
  apiLevel: 0,
  variant: "surface",
  blur: true,
  reduceTransparency: false,
  liquidGlass: false,
  hasBlurTarget: false,
};

describe("resolveGlassRender", () => {
  it("blurs on web with no backdrop in scope", () => {
    expect(resolveGlassRender(base)).toBe("blur");
  });

  it("draws solid when blur is off or transparency is reduced", () => {
    expect(resolveGlassRender({ ...base, blur: false })).toBe("solid");
    expect(resolveGlassRender({ ...base, reduceTransparency: true })).toBe("solid");
  });

  it("uses Liquid Glass for iOS controls only where it is available", () => {
    const ios = { ...base, os: "ios" as const };
    expect(resolveGlassRender({ ...ios, variant: "control", liquidGlass: true })).toBe("liquid");
    expect(resolveGlassRender({ ...ios, variant: "control", liquidGlass: false })).toBe("blur");
    expect(resolveGlassRender({ ...ios, variant: "surface", liquidGlass: true })).toBe("blur");
  });

  it("keeps Liquid Glass under Reduce Transparency but not with blur off", () => {
    const control = { ...base, os: "ios" as const, variant: "control" as const, liquidGlass: true };
    expect(resolveGlassRender({ ...control, reduceTransparency: true })).toBe("liquid");
    expect(resolveGlassRender({ ...control, blur: false })).toBe("solid");
  });

  it("blurs on Android 12+ only outside a backdrop it can target", () => {
    const android = { ...base, os: "android" as const, apiLevel: 34 };
    expect(resolveGlassRender({ ...android, hasBlurTarget: true })).toBe("blur");
    expect(resolveGlassRender({ ...android, hasBlurTarget: false })).toBe("solid");
    expect(resolveGlassRender({ ...android, hasBlurTarget: true, apiLevel: 30 })).toBe("solid");
  });
});
