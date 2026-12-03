import { contrastRatio, parseColor, toHex } from "./cssColor";

describe("cssColor", () => {
    it.each(["#fff", "#FFFFFF", "white", "rgb(255, 255, 255)", "rgb(255 255 255)", "rgba(255, 255, 255, 1)"])(
        "reads %s",
        (text) => {
            expect(parseColor(text)).toEqual({ r: 255, g: 255, b: 255, a: 1 });
        }
    );

    it("reads alpha", () => {
        expect(parseColor("rgba(28, 29, 43, 0.5)").a).toBe(0.5);
        expect(parseColor("#1c1d2b80").a).toBeCloseTo(0.5, 2);
        expect(parseColor("transparent")).toEqual({ r: 0, g: 0, b: 0, a: 0 });
    });

    it.each(["var(--bs-white)", "color-mix(in srgb, var(--a) 20%, transparent)", "inherit"])("throws on %s", (text) => {
        expect(() => parseColor(text)).toThrow(`Not a colour: ${text}`);
    });

    it("writes hex with rounded channels", () => {
        expect(toHex(parseColor("rgb(247.2, 245, 250)"))).toBe("#f7f5fa");
        expect(toHex(parseColor("rgba(28, 29, 43, 0.5)"))).toBe("#1c1d2b80");
    });

    it("measures contrast like WCAG and refuses translucent colours", () => {
        expect(contrastRatio(parseColor("#000"), parseColor("#fff"))).toBeCloseTo(21, 5);
        expect(contrastRatio(parseColor("#777"), parseColor("#777"))).toBe(1);
        expect(() => contrastRatio(parseColor("rgba(0, 0, 0, 0.5)"), parseColor("#fff"))).toThrow("Translucent colour");
    });
});
