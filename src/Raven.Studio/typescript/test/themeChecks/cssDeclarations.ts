import { pathToFileURL } from "url";
import { type AtRule, type Declaration, parse, type Rule } from "postcss";
import type { CompiledCss } from "./scssCompiler";

export interface SourceLocation {
    file: string;
    line: number;
}

export interface CssDeclaration {
    context: string;
    selectors: string[];
    property: string;
    value: string;
    source: SourceLocation | null;
}

export function collectDeclarations({ css, sourceMap, file }: CompiledCss): CssDeclaration[] {
    const root = parse(css, { from: pathToFileURL(file).href, map: { prev: sourceMap } });
    const declarations: CssDeclaration[] = [];
    root.walkDecls((declaration) => {
        declarations.push({
            context: enclosingContainers(declaration).map(describeContainer).join(" » "),
            selectors: declaration.parent?.type === "rule" ? declaration.parent.selectors.map(collapseWhitespace) : [],
            property: declaration.prop,
            value: declaration.value,
            source: sourceOf(declaration),
        });
    });
    return declarations;
}

function enclosingContainers(declaration: Declaration): (AtRule | Rule)[] {
    const containers: (AtRule | Rule)[] = [];
    for (let parent = declaration.parent; parent && parent.type !== "root"; parent = parent.parent) {
        containers.unshift(parent);
    }
    return containers;
}

function describeContainer(container: AtRule | Rule): string {
    return collapseWhitespace(
        container.type === "atrule" ? `@${container.name} ${container.params}` : container.selector
    );
}

function sourceOf(declaration: Declaration): SourceLocation | null {
    const start = declaration.source?.start;
    const origin = start && declaration.source?.input.origin(start.line, start.column);
    return origin && origin.file ? { file: origin.file, line: origin.line } : null;
}

function collapseWhitespace(text: string): string {
    return text.replace(/\s+/g, " ").trim();
}
