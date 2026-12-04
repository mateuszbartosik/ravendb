import path from "path";
import { compareThemes, findTokenHint, formatDarkOnlyValues, readThemeTokens } from "./compareThemes";
import type { CssDeclaration } from "./cssDeclarations";
import { STUDIO_DIR } from "./scssCompiler";

const SIDEBAR_FILE = path.join(STUDIO_DIR, "typescript/components/A.scss");
const TOKENS = readThemeTokens(
    "$panel-bg-1-var: var(--panel-bg-1);\n$text-muted-var: var(--text-muted);\n$white: #fff;\n"
);

function declaration(value: string, overrides: Partial<CssDeclaration> = {}): CssDeclaration {
    return {
        context: ".sidebar",
        selectors: [".sidebar"],
        property: "background",
        value,
        source: { file: SIDEBAR_FILE, line: 33 },
        ...overrides,
    };
}

const noLine = () => "";

describe("compareThemes", () => {
    it("reports a value that differs, with the values of the compared themes", () => {
        expect(
            compareThemes(
                [declaration("#1c1d2b")],
                { light: [declaration("#e5e6ea")], blue: [declaration("#1c1d2b")] },
                noLine
            )
        ).toEqual({
            kind: "compared",
            darkOnlyValues: [
                { declaration: declaration("#1c1d2b"), sourceLine: "", values: { light: "#e5e6ea", blue: "#1c1d2b" } },
            ],
        });
    });

    it("doesn't report the same colour written differently", () => {
        const asBuilt = [
            declaration("#fff"),
            declaration("1px solid rgb(255 255 255)"),
            declaration("rgba(247.2, 245, 250, 0.5)"),
        ];
        const light = [declaration("white"), declaration("1px solid #FFFFFF"), declaration("#f7f5fa80")];
        expect(compareThemes(asBuilt, { light }, noLine)).toEqual({ kind: "compared", darkOnlyValues: [] });
    });

    it("compares a rule scoped to a theme only in that theme", () => {
        const scoped = (value: string) => declaration(value, { selectors: ["body[data-theme=blue] .x"] });
        expect(
            compareThemes([scoped("#79788c")], { blue: [scoped("#79788c")], classic: [scoped("#8b8d98")] }, noLine)
        ).toEqual({
            kind: "compared",
            darkOnlyValues: [],
        });
    });

    it("skips values made by random()", () => {
        expect(
            compareThemes([declaration("12px")], { light: [declaration("31px")] }, () => "top: random(40) + px;")
        ).toEqual({
            kind: "compared",
            darkOnlyValues: [],
        });
    });

    it.each([
        ["a different count", [declaration("#000"), declaration("#fff")]],
        ["a different property", [declaration("#000", { property: "color" })]],
    ])("reports %s as a different shape", (_case, light) => {
        expect(compareThemes([declaration("#000")], { light }, noLine)).toMatchObject({
            kind: "shapeDiffers",
            theme: "light",
        });
    });
});

describe("token hints", () => {
    it("reads the -var tokens", () => {
        expect([...TOKENS]).toEqual(["panel-bg-1-var", "text-muted-var"]);
    });

    it.each([
        ["background: colors.$panel-bg-1;", { token: "colors.$panel-bg-1-var", isInColorFunction: false }],
        ["color: bs5variables.$text-muted-color;", { token: "colors.$text-muted-var", isInColorFunction: false }],
        ["color: rgba(colors.$text-muted-color, 0.5);", { token: "colors.$text-muted-var", isInColorFunction: true }],
        [
            "color: darken(bs5variables.$text-muted-color, 10%);",
            { token: "colors.$text-muted-var", isInColorFunction: true },
        ],
        [
            "color: color-mix(in srgb, colors.$text-muted-color 50%, transparent);",
            { token: "colors.$text-muted-var", isInColorFunction: false },
        ],
        ["color: colors.$color-4;", null],
        ["color: $active-color;", null],
    ])("hints %s", (line, hint) => {
        expect(findTokenHint(line, TOKENS)).toEqual(hint);
    });
});

describe("formatDarkOnlyValues", () => {
    it("writes one entry per source line, sorted, with the token or the values per theme", () => {
        const sidebar = {
            declaration: declaration("#1c1d2b"),
            sourceLine: "background: colors.$panel-bg-1;",
            values: { light: "#e5e6ea" },
        };
        const icon = (selector: string) => ({
            declaration: declaration("#c072ee", {
                context: selector,
                selectors: [selector],
                property: "color",
                source: { file: SIDEBAR_FILE, line: 109 },
            }),
            sourceLine: 'color: map-get($variant, "icon");',
            values: { light: "#c072ee", blue: "#c072ee", classic: "#cf1f5d" },
        });
        expect(formatDarkOnlyValues([icon(".card.etl .task-icon"), sidebar, icon(".card.ai .task-icon")], TOKENS)).toBe(
            [
                "typescript/components/A.scss:33  .sidebar { background: #1c1d2b }",
                "  Stuck on the Dark value. Use colors.$panel-bg-1-var. On the page it gives the page look; for the card look, make the element a card surface.",
                "typescript/components/A.scss:109  .card.etl .task-icon { color: #c072ee } (and 1 more selector)",
                "  Stuck on the Dark value. No -var token on this line. Per theme: dark #c072ee · light #c072ee · blue #c072ee · classic #cf1f5d",
            ].join("\n")
        );
    });

    it("points a token inside a color function to color-mix()", () => {
        const fadedText = {
            declaration: declaration("rgba(162, 160, 176, 0.5)", { property: "color" }),
            sourceLine: "color: rgba(colors.$text-muted-color, 0.5);",
            values: { light: "rgba(102, 109, 138, 0.5)" },
        };
        expect(formatDarkOnlyValues([fadedText], TOKENS)).toContain(
            "  Stuck on the Dark value. Use colors.$text-muted-var in color-mix(): Sass color functions like rgba() can't take a -var token. For N% opacity: color-mix(in srgb, colors.$text-muted-var N%, transparent)."
        );
    });
});
