import { COLOR_PATTERN, parseColor, toHex } from "./cssColor";
import type { CssDeclaration, SourceLocation } from "./cssDeclarations";
import { type Theme, THEMES, toStudioPath } from "./scssCompiler";

export type ThemeValues = Partial<Record<Theme, string>>;

export interface DarkOnlyValue {
    declaration: CssDeclaration;
    sourceLine: string;
    values: ThemeValues;
}

export type ThemeComparison =
    | { kind: "compared"; darkOnlyValues: DarkOnlyValue[] }
    | { kind: "shapeDiffers"; theme: Theme; detail: string };

const THEME_SCOPE_PATTERN = /\[data-theme=["']?([\w-]+)["']?\]/g;
const THEME_TOKEN_PATTERN = /^\$([\w-]+-var)\s*:/gm;
const TOKEN_CANDIDATE_PATTERN = /\b(?:colors|bs5variables)\.\$([\w-]+)/g;
const COLOR_FUNCTION_CALL_PATTERN =
    /(?<![\w.-])(?:rgba?|hsla?|mix|lighten|darken|saturate|desaturate|adjust-hue|opacify|fade-?in|transparentize|fade-?out|(?:adjust|scale|change|tint|shade|shift)-color|color-contrast|color\.[\w-]+)\s*$/;
const BACKGROUND_PROPERTIES = new Set(["background", "background-color"]);
const CARD_SURFACE_ADVICE = "On the page it gives the page look; for the card look, make the element a card surface.";

export interface TokenHint {
    token: string;
    isInColorFunction: boolean;
}

export function normalizeColors(value: string): string {
    return value.replace(COLOR_PATTERN, (color) => toHex(parseColor(color)));
}

export function compareThemes(
    asBuilt: CssDeclaration[],
    byTheme: Partial<Record<Theme, CssDeclaration[]>>,
    readSourceLine: (source: SourceLocation) => string
): ThemeComparison {
    for (const theme of THEMES) {
        const themed = byTheme[theme];
        const detail = themed && findShapeDifference(asBuilt, themed, theme);
        if (detail) {
            return { kind: "shapeDiffers", theme, detail };
        }
    }

    const darkOnlyValues: DarkOnlyValue[] = [];
    asBuilt.forEach((declaration, index) => {
        const values: ThemeValues = {};
        for (const theme of themesComparedFor(declaration)) {
            const themedValue = byTheme[theme]?.[index].value;
            if (themedValue !== undefined) {
                values[theme] = themedValue;
            }
        }
        const builtValue = normalizeColors(declaration.value);
        const differs = Object.values(values).some((value) => normalizeColors(value) !== builtValue);
        if (!differs) {
            return;
        }
        const sourceLine = declaration.source ? readSourceLine(declaration.source) : "";
        if (!sourceLine.includes("random(")) {
            darkOnlyValues.push({ declaration, sourceLine, values });
        }
    });
    return { kind: "compared", darkOnlyValues };
}

export function readThemeTokens(colorsSource: string): Set<string> {
    return new Set([...colorsSource.matchAll(THEME_TOKEN_PATTERN)].map(([, token]) => token));
}

export function findTokenHint(sourceLine: string, tokens: Set<string>): TokenHint | null {
    for (const match of sourceLine.matchAll(TOKEN_CANDIDATE_PATTERN)) {
        const [, name] = match;
        const token = [`${name}-var`, `${name.replace(/-color$/, "")}-var`].find((candidate) => tokens.has(candidate));
        if (token) {
            return { token: `colors.$${token}`, isInColorFunction: hasColorFunctionAround(sourceLine, match.index) };
        }
    }
    return null;
}

export function formatDarkOnlyValues(darkOnlyValues: DarkOnlyValue[], tokens: Set<string>): string {
    const bySourceLine = new Map<string, DarkOnlyValue[]>();
    for (const darkOnlyValue of [...darkOnlyValues].sort((first, second) =>
        compareSources(first.declaration.source, second.declaration.source)
    )) {
        const key = sourceKey(darkOnlyValue.declaration);
        bySourceLine.set(key, [...(bySourceLine.get(key) ?? []), darkOnlyValue]);
    }
    return [...bySourceLine.values()].flatMap((entries) => formatEntry(entries, tokens)).join("\n");
}

function findShapeDifference(asBuilt: CssDeclaration[], themed: CssDeclaration[], theme: Theme): string | null {
    const commonLength = Math.min(asBuilt.length, themed.length);
    for (let index = 0; index < commonLength; index++) {
        const built = asBuilt[index];
        const other = themed[index];
        if (built.context !== other.context || built.property !== other.property) {
            return `declaration ${index + 1} is ${describe(built)} as built, ${describe(other)} in ${theme}`;
        }
    }
    if (asBuilt.length !== themed.length) {
        return `${asBuilt.length} declarations as built, ${themed.length} in ${theme}`;
    }
    return null;
}

function hasColorFunctionAround(sourceLine: string, index: number): boolean {
    let closedGroups = 0;
    for (let position = index - 1; position >= 0; position--) {
        if (sourceLine[position] === ")") {
            closedGroups++;
        } else if (sourceLine[position] === "(" && closedGroups > 0) {
            closedGroups--;
        } else if (sourceLine[position] === "(" && COLOR_FUNCTION_CALL_PATTERN.test(sourceLine.slice(0, position))) {
            return true;
        }
    }
    return false;
}

function themesComparedFor({ selectors }: CssDeclaration): readonly Theme[] {
    const scopes = selectors.map((selector) => [...selector.matchAll(THEME_SCOPE_PATTERN)].map(([, name]) => name));
    if (scopes.length === 0 || scopes.some((names) => names.length === 0)) {
        return THEMES;
    }
    const scopedThemes = new Set(scopes.flat());
    return THEMES.filter((theme) => scopedThemes.has(theme));
}

function compareSources(first: SourceLocation | null, second: SourceLocation | null): number {
    if (!first || !second) {
        return Number(!first) - Number(!second);
    }
    const firstFile = toStudioPath(first.file);
    const secondFile = toStudioPath(second.file);
    if (firstFile !== secondFile) {
        return firstFile < secondFile ? -1 : 1;
    }
    return first.line - second.line;
}

function sourceKey({ source, context, property }: CssDeclaration): string {
    return source ? `${source.file}:${source.line}` : `${context} { ${property} }`;
}

function formatEntry(entries: DarkOnlyValue[], tokens: Set<string>): string[] {
    const [{ declaration, sourceLine, values }] = entries;
    const location = declaration.source
        ? `${toStudioPath(declaration.source.file)}:${declaration.source.line}`
        : "(no source map)";
    const otherSelectorCount = new Set(entries.map((entry) => entry.declaration.context)).size - 1;
    const otherSelectors =
        otherSelectorCount > 0
            ? ` (and ${otherSelectorCount} more selector${otherSelectorCount === 1 ? "" : "s"})`
            : "";
    const hint = findTokenHint(sourceLine, tokens);
    const advice = hint
        ? adviseToken(hint, declaration.property)
        : `No -var token on this line. Per theme: ${listValuesPerTheme(declaration.value, values)}`;
    return [`${location}  ${describe(declaration)}${otherSelectors}`, `  Stuck on the Dark value. ${advice}`];
}

function adviseToken({ token, isInColorFunction }: TokenHint, property: string): string {
    const useToken = isInColorFunction
        ? `Use ${token} in color-mix(): Sass color functions like rgba() can't take a -var token. For N% opacity: color-mix(in srgb, ${token} N%, transparent).`
        : `Use ${token}.`;
    return BACKGROUND_PROPERTIES.has(property) ? `${useToken} ${CARD_SURFACE_ADVICE}` : useToken;
}

function listValuesPerTheme(darkValue: string, values: ThemeValues): string {
    const themedValues = THEMES.flatMap((theme) => (values[theme] === undefined ? [] : [`${theme} ${values[theme]}`]));
    return [`dark ${darkValue}`, ...themedValues].join(" · ");
}

function describe({ context, property, value }: CssDeclaration): string {
    return `${context} { ${property}: ${value} }`;
}
