import { fileURLToPath, pathToFileURL } from "url";
import { type AtRule, type Declaration, parse, type Root, type Rule } from "postcss";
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
    const findSource = createSourceFinder(root);
    const declarations: CssDeclaration[] = [];
    root.walkDecls((declaration) => {
        declarations.push({
            context: enclosingContainers(declaration).map(describeContainer).join(" » "),
            selectors: declaration.parent?.type === "rule" ? declaration.parent.selectors.map(collapseWhitespace) : [],
            property: declaration.prop,
            value: declaration.value,
            source: findSource(declaration),
        });
    });
    return declarations;
}

function createSourceFinder(root: Root): (declaration: Declaration) => SourceLocation | null {
    const consumer = root.source?.input.map?.consumer();
    const filesBySourceUrl = new Map<string, string>();
    return (declaration) => {
        const start = declaration.source?.start;
        if (!consumer || !start) {
            return null;
        }
        const { source, line } = consumer.originalPositionFor({ line: start.line, column: start.column - 1 });
        if (!source?.startsWith("file:")) {
            return null;
        }
        let file = filesBySourceUrl.get(source);
        if (file === undefined) {
            file = fileURLToPath(source);
            filesBySourceUrl.set(source, file);
        }
        return { file, line };
    };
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

function collapseWhitespace(text: string): string {
    return text.replace(/\s+/g, " ").trim();
}
