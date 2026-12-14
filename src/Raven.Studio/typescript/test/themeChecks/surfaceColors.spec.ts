import path from "path";
import { type Cascade, createCascade, type ElementChain } from "./cssCascade";
import { COLOR_PATTERN, contrastRatio, parseColor, type Rgba, toHex } from "./cssColor";
import { collectDeclarations } from "./cssDeclarations";
import {
    BUNDLE_COMPILE_TIMEOUT_MS,
    BUNDLE_THEMES,
    BUNDLES,
    compileScss,
    disposeScssCompiler,
    STYLESHEET_COMPILE_TIMEOUT_MS,
} from "./scssCompiler";

const VAR_TOKENS_FILE = path.join(__dirname, "varTokens.scss");
const VAR_REFERENCE = /var\((--[\w-]+)/g;

const CARD_CHAIN: ElementChain = [[".card"], [".bs5"], [":root"]];
const POPOVER_CHAIN: ElementChain = [[".popover"], [":root"]];
const TOOLTIP_CHAIN: ElementChain = [[".tooltip-inner"], [".tooltip"], [":root"]];
const SURFACES: { name: string; chain: ElementChain; background: string }[] = [
    { name: "page", chain: [[":root"]], background: "--bs-body-bg" },
    { name: "card", chain: CARD_CHAIN, background: "background-color" },
    { name: "dropdown menu", chain: [[".dropdown-menu"], [".bs5"], [":root"]], background: "background-color" },
    {
        name: "modal",
        chain: [[".modal-content"], [".modal-dialog"], [".modal"], [".bs5"], [":root"]],
        background: "background-color",
    },
    { name: "popover", chain: POPOVER_CHAIN, background: "background-color" },
];
const SELECT_FIELD_CHAIN: ElementChain = [[".react-select__control"], [".react-select-container"], [".bs5"], [":root"]];
const PAGE_CHAIN: ElementChain = [[".bs5"], [":root"]];
const TEXT_CONTEXTS = [
    { name: "page", chain: PAGE_CHAIN },
    { name: "card", chain: CARD_CHAIN },
];
const TEXT_UTILITIES = [
    { utility: ".text-body", token: "--text-color" },
    { utility: ".link-muted", token: "--text-muted" },
];
const TEXT_BUTTON: ElementChain = [[".btn", ".btn-text"]];
const INPUT_ADDON_CHAIN: ElementChain = [[".input-group-text"], [".input-group"]];
const INPUT_ADDON_PROPERTIES = ["color", "background-color"];
const ROW_BACKGROUNDS = ["--row-bg", "--row-even-bg"];
const TABLE_VALUE_COLORS = ["--token-string", "--token-number", "--token-boolean"];
const LINK_COLORS = ["--link-color", "--bs-link-color"];
const FLOATING_SURFACES = [
    { name: "tooltip", chain: TOOLTIP_CHAIN },
    { name: "popover", chain: POPOVER_CHAIN },
];
const TEXT_TOKENS = [
    { name: "emphasis", token: "--text-emphasis" },
    { name: "regular", token: "--text-color" },
    { name: "muted", token: "--text-muted" },
];
const NESTED_BACKGROUNDS = ["--panel-bg-1", "--panel-bg-2", "--panel-bg-3", "--well-bg"];
const MIN_TEXT_CONTRAST = 4.5;
const MAX_NESTED_CONTRAST = 2;
const MIN_POPOVER_EDGE_CONTRAST = 1.5;
const BLACK = parseColor("#000000");
const WHITE = parseColor("#ffffff");

let varTokenProperties: string[] = [];

beforeAll(() => {
    varTokenProperties = findVarTokenProperties();
}, STYLESHEET_COMPILE_TIMEOUT_MS);

afterAll(() => {
    disposeScssCompiler();
});

describe.each(BUNDLE_THEMES)("Surface colours in %s", (theme) => {
    let cascade: Cascade;

    beforeAll(() => {
        cascade = createCascade(compileScss(BUNDLES[theme]).css);
    }, BUNDLE_COMPILE_TIMEOUT_MS);

    it.each(SURFACES)("$name has text made for its background", ({ chain, background }) => {
        const backgroundColor = parseColor(cascade.resolve(chain, background));
        const problems = [
            ...findTextProblems(cascade, chain, backgroundColor),
            ...findNestedBackgroundProblems(cascade, chain, backgroundColor),
        ];
        expect(problems).toEqual([]);
    });

    it("select field has text made for the field", () => {
        const field = parseColor(cascade.resolve(SELECT_FIELD_CHAIN, "--input-bg"));
        expect(findTextProblems(cascade, SELECT_FIELD_CHAIN, field)).toEqual([]);
    });

    it.each(SURFACES)("table rows on $name have text made for them", ({ chain }) => {
        const problems = ROW_BACKGROUNDS.flatMap((token) =>
            findTextProblems(cascade, chain, parseColor(cascade.resolve(chain, token))).map(
                (problem) => `${token}: ${problem}`
            )
        );
        expect(problems).toEqual([]);
    });

    it.each(TEXT_CONTEXTS)("table values on the $name read on its rows", ({ chain }) => {
        expect(findColorsBelowTextContrast(cascade, chain, TABLE_VALUE_COLORS, ROW_BACKGROUNDS)).toEqual([]);
    });

    it("links in a card read on the card's rows", () => {
        expect(findColorsBelowTextContrast(cascade, CARD_CHAIN, LINK_COLORS, ROW_BACKGROUNDS)).toEqual([]);
    });

    it.each(TEXT_CONTEXTS)("text utilities on the $name use its text colours", ({ chain }) => {
        const mismatches = TEXT_UTILITIES.flatMap(({ utility, token }) => {
            const color = toHex(parseColor(cascade.resolve([[utility], ...chain], "color")));
            const expected = toHex(parseColor(cascade.resolve(chain, token)));
            return color === expected ? [] : [`${utility} is ${color}, ${token} is ${expected}`];
        });
        expect(mismatches).toEqual([]);
    });

    it.each(TEXT_CONTEXTS)("text button focus ring on the $name uses its text colour", ({ chain }) => {
        const ring = cascade.resolve([...TEXT_BUTTON, ...chain], "--bs-btn-focus-box-shadow");
        const [ringColor = ring] = ring.match(COLOR_PATTERN) ?? [];
        const textColor = toHex(parseColor(cascade.resolve(chain, "--text-color")));
        expect(toHex({ ...parseColor(ringColor), a: 1 })).toBe(textColor);
    });

    it("input add-on looks the same on the page as in a card", () => {
        const describeAddOn = (chain: ElementChain) =>
            INPUT_ADDON_PROPERTIES.map((property) =>
                toHex(parseColor(cascade.resolve([...INPUT_ADDON_CHAIN, ...chain], property)))
            );
        expect(describeAddOn(PAGE_CHAIN)).toEqual(describeAddOn(CARD_CHAIN));
    });

    it("tooltip text is readable", () => {
        const text = parseColor(cascade.resolve(TOOLTIP_CHAIN, "color"));
        const background = parseColor(cascade.resolve(TOOLTIP_CHAIN, "background-color"));
        expect(contrastRatio(text, background)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
    });

    it.each(FLOATING_SURFACES)("$name is light or dark like the cards", ({ chain }) => {
        const card = parseColor(cascade.resolve(CARD_CHAIN, "background-color"));
        const surface = parseColor(cascade.resolve(chain, "background-color"));
        expect(lightness(surface)).toBe(lightness(card));
    });

    it("popover border stands out from its background", () => {
        const background = parseColor(cascade.resolve(POPOVER_CHAIN, "background-color"));
        const border = parseColor(cascade.resolve(POPOVER_CHAIN, "--bs-popover-border-color"));
        expect(contrastRatio(border, background)).toBeGreaterThanOrEqual(MIN_POPOVER_EDGE_CONTRAST);
    });

    it("sets every custom property a -var token names", () => {
        expect(varTokenProperties.filter((property) => !isSetOnRoot(cascade, property))).toEqual([]);
    });
});

function findVarTokenProperties(): string[] {
    const values = collectDeclarations(compileScss(VAR_TOKENS_FILE)).map(({ value }) => value);
    const properties = values.flatMap((value) => Array.from(value.matchAll(VAR_REFERENCE), ([, property]) => property));
    return [...new Set(properties)];
}

function isSetOnRoot(cascade: Cascade, property: string): boolean {
    try {
        cascade.resolve([[":root"]], property);
        return true;
    } catch {
        return false;
    }
}

function findTextProblems(cascade: Cascade, chain: ElementChain, background: Rgba): string[] {
    const texts = TEXT_TOKENS.map(({ name, token }) => ({
        name,
        ratio: contrastRatio(parseColor(cascade.resolve(chain, token)), background),
    }));
    const problems: string[] = [];
    for (let index = 1; index < texts.length; index++) {
        const stronger = texts[index - 1];
        const weaker = texts[index];
        if (stronger.ratio < weaker.ratio) {
            problems.push(
                `${stronger.name} ${formatRatio(stronger.ratio)} is lower than ${weaker.name} ${formatRatio(weaker.ratio)}`
            );
        }
    }
    const [strongest] = texts;
    if (strongest.ratio < MIN_TEXT_CONTRAST) {
        problems.push(`${strongest.name} ${formatRatio(strongest.ratio)} is below ${MIN_TEXT_CONTRAST}:1`);
    }
    return problems;
}

function findColorsBelowTextContrast(
    cascade: Cascade,
    chain: ElementChain,
    colorTokens: string[],
    backgroundTokens: string[]
): string[] {
    return colorTokens.flatMap((colorToken) => {
        const color = parseColor(cascade.resolve(chain, colorToken));
        return backgroundTokens.flatMap((backgroundToken) => {
            const ratio = contrastRatio(color, parseColor(cascade.resolve(chain, backgroundToken)));
            return ratio < MIN_TEXT_CONTRAST
                ? [`${colorToken} ${toHex(color)} on ${backgroundToken} is ${formatRatio(ratio)}`]
                : [];
        });
    });
}

function findNestedBackgroundProblems(cascade: Cascade, chain: ElementChain, background: Rgba): string[] {
    return NESTED_BACKGROUNDS.flatMap((token) => {
        const color = parseColor(cascade.resolve(chain, token));
        const ratio = contrastRatio(color, background);
        return ratio > MAX_NESTED_CONTRAST
            ? [`${token} ${toHex(color)} is ${formatRatio(ratio)} from the background, above ${MAX_NESTED_CONTRAST}:1`]
            : [];
    });
}

function lightness(color: Rgba): "light" | "dark" {
    return contrastRatio(color, BLACK) > contrastRatio(color, WHITE) ? "light" : "dark";
}

function formatRatio(ratio: number): string {
    return `${ratio.toFixed(1)}:1`;
}
