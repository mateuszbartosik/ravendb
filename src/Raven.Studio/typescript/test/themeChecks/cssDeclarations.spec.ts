import fs from "fs";
import { collectDeclarations } from "./cssDeclarations";
import { compileScss, disposeScssCompiler } from "./scssCompiler";
import { createScssProbes } from "./scssProbes";

const probes = createScssProbes();

afterAll(() => {
    probes.remove();
    disposeScssCompiler();
});

describe("collectDeclarations", () => {
    it("gives each declaration its context and original line", () => {
        const file = probes.write("@media (min-width: 10px) {\n  .a {\n    .b { color: red; }\n  }\n}\n");
        const declarations = collectDeclarations(compileScss(file));
        expect(declarations).toEqual([
            {
                context: "@media (min-width: 10px) » .a .b",
                selectors: [".a .b"],
                property: "color",
                value: "red",
                source: { file: expect.any(String), line: 3 },
            },
        ]);
        expect(fs.realpathSync.native(declarations[0].source?.file ?? "")).toBe(fs.realpathSync.native(file));
    });
});
