import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { compareThemes, formatDarkOnlyValues, readThemeTokens } from "./compareThemes";
import { collectDeclarations, type CssDeclaration, type SourceLocation } from "./cssDeclarations";
import {
    BUNDLES,
    type CompiledCss,
    compileScss,
    createThemedScssRoots,
    SCSS_DIR,
    type Theme,
    toStudioPath,
} from "./scssCompiler";

export interface DarkOnlyValuesCheck {
    expectToFollowTheme(file: string, themes: readonly Theme[]): void;
    expectBundleToFollowTheme(theme: Theme): void;
    remove(): void;
}

export function createDarkOnlyValuesCheck(): DarkOnlyValuesCheck {
    const themed = createThemedScssRoots();
    const tokens = readThemeTokens(fs.readFileSync(path.join(SCSS_DIR, "_colors.scss"), "utf8"));
    const sourceLines = new Map<string, string[]>();

    const readSourceLine = ({ file, line }: SourceLocation): string => {
        let lines = sourceLines.get(file);
        if (!lines) {
            lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
            sourceLines.set(file, lines);
        }
        return (lines[line - 1] ?? "").trim();
    };

    const expectSameValuesInThemes = (
        file: string,
        themes: readonly Theme[],
        { setsItsOwnTheme }: { setsItsOwnTheme: boolean }
    ): void => {
        const asBuilt = collectDeclarations(compileScss(file));
        const byTheme: Partial<Record<Theme, CssDeclaration[]>> = {};
        for (const theme of themes) {
            const compiled = compileScss(file, themed.roots[theme]);
            if (!setsItsOwnTheme) {
                expectNoDirectScssLoads(compiled);
            }
            byTheme[theme] = collectDeclarations(compiled);
        }

        const comparison = compareThemes(asBuilt, byTheme, readSourceLine);
        if (comparison.kind === "shapeDiffers") {
            throw new Error(`Can't compare ${toStudioPath(file)} in ${comparison.theme}: ${comparison.detail}`);
        }
        if (comparison.darkOnlyValues.length > 0) {
            throw new Error(formatDarkOnlyValues(comparison.darkOnlyValues, tokens));
        }
    };

    return {
        expectToFollowTheme(file, themes) {
            expectSameValuesInThemes(file, themes, { setsItsOwnTheme: false });
        },
        expectBundleToFollowTheme(theme) {
            expectSameValuesInThemes(BUNDLES[theme], [theme], { setsItsOwnTheme: true });
        },
        remove() {
            themed.remove();
        },
    };
}

function expectNoDirectScssLoads({ file, loadedUrls }: CompiledCss): void {
    const directLoad = loadedUrls
        .filter((url) => url.protocol === "file:")
        .map((url) => fileURLToPath(url))
        .find((loadedFile) => isInsideDirectory(SCSS_DIR, loadedFile));
    if (directLoad) {
        throw new Error(
            `Can't compare ${toStudioPath(file)}: it loads ${toStudioPath(directLoad)} directly, so the check sees only the Dark values. Use @use "${toScssUseUrl(directLoad)}".`
        );
    }
}

function isInsideDirectory(directory: string, file: string): boolean {
    const relative = path.relative(directory, file);
    return relative !== "" && !relative.startsWith("..") && !path.isAbsolute(relative);
}

function toScssUseUrl(scssFile: string): string {
    const { dir, name } = path.parse(path.relative(SCSS_DIR, scssFile));
    return path.posix.join("Content/scss", dir.split(path.sep).join("/"), name.replace(/^_/, ""));
}
