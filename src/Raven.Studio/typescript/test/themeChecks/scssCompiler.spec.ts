import fs from "fs";
import os from "os";
import path from "path";
import { compileScss, createThemedScssRoots, disposeScssCompiler, STUDIO_DIR, toStudioPath } from "./scssCompiler";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "scss-compiler-"));
let probeCount = 0;

function writeProbe(source: string): string {
    probeCount += 1;
    const file = path.join(tempDir, `probe-${probeCount}.scss`);
    fs.writeFileSync(file, source);
    return file;
}

afterAll(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
    disposeScssCompiler();
});

describe("scssCompiler", () => {
    it("compiles with the default theme, or with a themed copy of Content/scss", () => {
        const probe = writeProbe('@use "Content/scss/colors"; .probe { content: "#{colors.$theme}"; }');
        const themed = createThemedScssRoots();
        try {
            expect(compileScss(probe).css).toContain('content: "default"');
            expect(compileScss(probe, themed.roots.light).css).toContain('content: "light"');
            expect(compileScss(probe, themed.roots.classic).css).toContain('content: "classic"');
        } finally {
            themed.remove();
        }
    });

    it("resolves ~ and the components alias like webpack", () => {
        const probe = writeProbe('@use "components/common/steps/Steps"; @import "~boostrap5/scss/functions";');
        expect(compileScss(probe).css).toContain(".step-bullet");
    });

    it("throws when a stylesheet doesn't compile", () => {
        expect(() => compileScss(path.join(tempDir, "missing.scss"))).toThrow();
    });

    it("throws when _colors.scss has no theme default to replace", () => {
        const scssDir = path.join(tempDir, "scss");
        fs.mkdirSync(scssDir);
        fs.writeFileSync(path.join(scssDir, "_colors.scss"), '$theme: "light";\n');
        expect(() => createThemedScssRoots(scssDir)).toThrow('$theme: "default" !default;');
    });

    it("removes its copies", () => {
        const themed = createThemedScssRoots();
        themed.remove();
        expect(Object.values(themed.roots).filter((root) => fs.existsSync(root))).toEqual([]);
    });

    it("names files relative to the Studio folder with forward slashes", () => {
        const file = path.join(STUDIO_DIR, "typescript", "components", "Probe.scss");
        expect(toStudioPath(file)).toBe("typescript/components/Probe.scss");
    });
});
