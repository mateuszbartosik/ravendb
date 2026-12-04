import { createCascade } from "./cssCascade";

const ROOT = [":root"];

describe("cssCascade", () => {
    it("inherits custom properties from the nearest ancestor that sets them", () => {
        const cascade = createCascade(":root { --a: #111; } .card { --a: #222; }");
        expect(cascade.resolve([[".card"], ROOT], "--a")).toBe("#222");
        expect(cascade.resolve([[".x"], [".card"], ROOT], "--a")).toBe("#222");
        expect(cascade.resolve([[".x"], ROOT], "--a")).toBe("#111");
    });

    it("picks the winner by importance, specificity, then order", () => {
        const chain = [[".card"], [".bs5"], ROOT];
        expect(createCascade(".bs5 .card { color: red; } .card { color: blue; }").resolve(chain, "color")).toBe("red");
        expect(createCascade(".card { color: red; } .card { color: blue; }").resolve(chain, "color")).toBe("blue");
        expect(
            createCascade(".card { color: red !important; } .bs5 .card { color: blue; }").resolve(chain, "color")
        ).toBe("red");
    });

    it("matches compound classes only when the element has them all", () => {
        const cascade = createCascade(".a.b { color: red; } .a { color: blue; }");
        expect(cascade.resolve([[".a", ".b"], ROOT], "color")).toBe("red");
        expect(cascade.resolve([[".a"], ROOT], "color")).toBe("blue");
    });

    it("resolves var() where the declaration applies, with fallbacks", () => {
        const cascade = createCascade(
            ":root { --bg: var(--panel); --panel: #111; --c: var(--none, #333); } .card { --panel: #222; }"
        );
        expect(cascade.resolve([[".card"], ROOT], "--bg")).toBe("#111");
        expect(cascade.resolve([[".card"], ROOT], "--c")).toBe("#333");
    });

    it("throws on a var() with no value and on a property that isn't set", () => {
        const cascade = createCascade(":root { --b: var(--none); color: red; }");
        expect(() => cascade.resolve([ROOT], "--b")).toThrow("--none is not set");
        expect(() => cascade.resolve([[".x"], ROOT], "color")).toThrow("color is not set");
    });

    it("ignores rules it can't match", () => {
        const cascade = createCascade(
            "body[data-theme=light] .card { --a: #999; } @media (min-width: 1px) { .card { --a: #888; } } :root { --a: #111; }"
        );
        expect(cascade.resolve([[".card"], ROOT], "--a")).toBe("#111");
    });
});
