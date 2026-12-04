import fs from "fs";
import path from "path";
import { compareThemes, formatDarkOnlyValues, readThemeTokens } from "./compareThemes";
import { collectDeclarations, type CssDeclaration, type SourceLocation } from "./cssDeclarations";
import { compileScss, createThemedScssRoots, STUDIO_DIR, type Theme, toStudioPath } from "./scssCompiler";

export interface DarkOnlyValuesCheck {
    expectToFollowTheme(file: string, themes: readonly Theme[]): void;
    remove(): void;
}

export function createDarkOnlyValuesCheck(): DarkOnlyValuesCheck {
    const themed = createThemedScssRoots();
    const tokens = readThemeTokens(fs.readFileSync(path.join(STUDIO_DIR, "wwwroot/Content/scss/_colors.scss"), "utf8"));
    const sourceLines = new Map<string, string[]>();

    const readSourceLine = ({ file, line }: SourceLocation): string => {
        let lines = sourceLines.get(file);
        if (!lines) {
            lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
            sourceLines.set(file, lines);
        }
        return (lines[line - 1] ?? "").trim();
    };

    return {
        expectToFollowTheme(file, themes) {
            const asBuilt = collectDeclarations(compileScss(file));
            const byTheme: Partial<Record<Theme, CssDeclaration[]>> = {};
            for (const theme of themes) {
                byTheme[theme] = collectDeclarations(compileScss(file, themed.roots[theme]));
            }

            const comparison = compareThemes(asBuilt, byTheme, readSourceLine);
            if (comparison.kind === "shapeDiffers") {
                throw new Error(`Can't compare ${toStudioPath(file)} in ${comparison.theme}: ${comparison.detail}`);
            }
            if (comparison.darkOnlyValues.length > 0) {
                throw new Error(formatDarkOnlyValues(comparison.darkOnlyValues, tokens));
            }
        },
        remove() {
            themed.remove();
        },
    };
}
