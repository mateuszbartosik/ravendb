import fs from "fs";
import path from "path";
import { resolveImport, STUDIO_DIR, toStudioPath } from "./scssCompiler";

export interface SharedStylesheets {
    stylesheets: string[];
    unresolved: string[];
}

const TYPESCRIPT_DIR = path.join(STUDIO_DIR, "typescript");
const TEST_HELPERS_DIR = path.join(TYPESCRIPT_DIR, "test");
const MODULE_PATTERN = /\.tsx?$/;
const STORY_OR_SPEC_PATTERN = /\.(?:stories|spec)\.tsx?$/;
const SCSS_IMPORT_PATTERN = /^\s*import\s+(?:[^;'"]*\s+from\s+)?["']([^"']+\.scss)["']/gm;
const SCSS_IMPORT_LINE_PATTERN = new RegExp(SCSS_IMPORT_PATTERN.source);
const IMPORT_KEYWORD_PATTERN = /\b(?:import|require)\b/;

export function findSharedStylesheets(): SharedStylesheets {
    const stylesheets = new Set<string>();
    const unresolved: string[] = [];
    for (const importer of listModules(TYPESCRIPT_DIR)) {
        const source = fs.readFileSync(importer, "utf8");
        for (const [, specifier] of source.matchAll(SCSS_IMPORT_PATTERN)) {
            const stylesheet = resolveSpecifier(importer, specifier);
            if (fs.existsSync(stylesheet)) {
                stylesheets.add(stylesheet);
            } else {
                unresolved.push(`${toStudioPath(importer)} -> ${specifier}`);
            }
        }
        for (const line of source.split(/\r?\n/)) {
            if (isUnrecognizedScssImport(line)) {
                unresolved.push(`${toStudioPath(importer)} -> ${line.trim()}`);
            }
        }
    }
    return { stylesheets: [...stylesheets].sort(), unresolved };
}

function listModules(dir: string): string[] {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            return fullPath === TEST_HELPERS_DIR ? [] : listModules(fullPath);
        }
        return MODULE_PATTERN.test(entry.name) && !STORY_OR_SPEC_PATTERN.test(entry.name) ? [fullPath] : [];
    });
}

function resolveSpecifier(importer: string, specifier: string): string {
    return specifier.startsWith(".") ? path.resolve(path.dirname(importer), specifier) : resolveImport(specifier);
}

function isUnrecognizedScssImport(line: string): boolean {
    return line.includes(".scss") && IMPORT_KEYWORD_PATTERN.test(line) && !SCSS_IMPORT_LINE_PATTERN.test(line);
}
