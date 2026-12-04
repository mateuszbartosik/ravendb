import fs from "fs";
import os from "os";
import path from "path";
import { pathToFileURL } from "url";
import * as sass from "sass";

export const STUDIO_DIR = path.resolve(__dirname, "../../..");

export const THEMES = ["light", "blue", "classic"] as const;
export type Theme = (typeof THEMES)[number];

export const BUNDLE_THEMES = ["dark", ...THEMES] as const;
export type BundleTheme = (typeof BUNDLE_THEMES)[number];

const CSS_DIR = path.join(STUDIO_DIR, "wwwroot", "Content", "css");

export const BUNDLES: Record<BundleTheme, string> = {
    dark: path.join(CSS_DIR, "bs5-styles.scss"),
    light: path.join(CSS_DIR, "bs5-styles-light.scss"),
    blue: path.join(CSS_DIR, "bs5-styles-blue.scss"),
    classic: path.join(CSS_DIR, "bs5-styles-classic.scss"),
};

export const STYLESHEET_COMPILE_TIMEOUT_MS = 15_000;
export const BUNDLE_COMPILE_TIMEOUT_MS = 30_000;

type SourceMap = NonNullable<sass.CompileResult["sourceMap"]>;

export interface CompiledCss {
    css: string;
    sourceMap: SourceMap;
    loadedUrls: URL[];
    file: string;
}

export interface ThemedScssRoots {
    roots: Record<Theme, string>;
    remove(): void;
}

export const SCSS_DIR = path.join(STUDIO_DIR, "wwwroot", "Content", "scss");
const NODE_MODULES_DIR = path.join(STUDIO_DIR, "node_modules");
const THEME_DEFAULT = '$theme: "default" !default;';
const SCSS_URL_PREFIX = "Content/scss/";

let compiler: sass.Compiler | null = null;

export function createThemedScssRoots(scssDir = SCSS_DIR): ThemedScssRoots {
    const colorsFile = path.join(scssDir, "_colors.scss");
    const colors = fs.readFileSync(colorsFile, "utf8");
    if (!colors.includes(THEME_DEFAULT)) {
        throw new Error(`${colorsFile} has no ${THEME_DEFAULT} line to replace with a theme`);
    }

    const tempDirs: string[] = [];
    const copyWithTheme = (theme: Theme): string => {
        const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), `theme-check-${theme}-`));
        tempDirs.push(tempDir);
        const root = path.join(tempDir, "scss");
        fs.cpSync(scssDir, root, { recursive: true });
        fs.writeFileSync(path.join(root, "_colors.scss"), colors.replace(THEME_DEFAULT, `$theme: "${theme}";`));
        return root;
    };

    return {
        roots: {
            light: copyWithTheme("light"),
            blue: copyWithTheme("blue"),
            classic: copyWithTheme("classic"),
        },
        remove() {
            for (const tempDir of tempDirs) {
                fs.rmSync(tempDir, { recursive: true, force: true });
            }
        },
    };
}

export function compileScss(file: string, scssRoot?: string): CompiledCss {
    compiler ??= sass.initCompiler();
    const { css, sourceMap, loadedUrls } = compiler.compile(file, {
        style: "expanded",
        sourceMap: true,
        quietDeps: true,
        silenceDeprecations: ["color-functions", "global-builtin", "import"],
        logger: sass.Logger.silent,
        importers: [{ findFileUrl: (url) => new URL(pathToFileURL(resolveImport(url, scssRoot)).href) }],
    });
    if (!sourceMap) {
        throw new Error(`Sass returned no source map for ${file}`);
    }
    return { css, sourceMap, loadedUrls, file };
}

export function disposeScssCompiler(): void {
    compiler?.dispose();
    compiler = null;
}

export function toStudioPath(file: string): string {
    return path.relative(STUDIO_DIR, file).split(path.sep).join("/");
}

export function resolveImport(url: string, scssRoot?: string): string {
    if (url.startsWith("~")) {
        return path.join(NODE_MODULES_DIR, url.slice(1));
    }
    if (scssRoot && url.startsWith(SCSS_URL_PREFIX)) {
        return path.join(scssRoot, url.slice(SCSS_URL_PREFIX.length));
    }
    if (url.startsWith("components/") || url.startsWith("common/")) {
        return path.join(STUDIO_DIR, "typescript", url);
    }
    if (url.startsWith("Content/")) {
        return path.join(STUDIO_DIR, "wwwroot", url);
    }
    if (url.startsWith("wwwroot/")) {
        return path.join(STUDIO_DIR, url);
    }
    return path.join(NODE_MODULES_DIR, url);
}
