import { type ChildNode, type Declaration, parse, type Rule } from "postcss";

export type ElementChain = string[][];

export interface Cascade {
    resolve(chain: ElementChain, property: string): string;
}

interface Candidate {
    compounds: string[][];
    specificity: number;
    isImportant: boolean;
    order: number;
    value: string;
}

const COMPOUND_PATTERN = /^(?::root|(?:\.[\w-]+)+)$/;
const CLASS_PATTERN = /\.[\w-]+/g;
const VAR_FUNCTION = "var(";

class NotSetError extends Error {}

export function createCascade(css: string): Cascade {
    const candidatesByProperty = collectCandidates(css);

    function resolve(chain: ElementChain, property: string): string {
        const candidates = candidatesByProperty.get(property) ?? [];
        const levels = property.startsWith("--") ? chain.length : 1;
        for (let level = 0; level < levels; level++) {
            const elementChain = chain.slice(level);
            const winner = pickWinner(candidates.filter((candidate) => matches(candidate.compounds, elementChain)));
            if (winner) {
                return substituteVariables(winner.value, elementChain);
            }
        }
        throw new NotSetError(`${property} is not set on ${describeChain(chain)}`);
    }

    function substituteVariables(value: string, chain: ElementChain): string {
        const start = value.indexOf(VAR_FUNCTION);
        if (start === -1) {
            return value;
        }
        const end = findClosingParenthesis(value, start + VAR_FUNCTION.length - 1);
        const [name, fallback] = splitVariableArguments(value.slice(start + VAR_FUNCTION.length, end));
        const substituted = resolveVariable(name, fallback, chain);
        return value.slice(0, start) + substituted + substituteVariables(value.slice(end + 1), chain);
    }

    function resolveVariable(name: string, fallback: string | undefined, chain: ElementChain): string {
        try {
            return resolve(chain, name);
        } catch (error) {
            if (fallback === undefined || !(error instanceof NotSetError)) {
                throw error;
            }
            return substituteVariables(fallback, chain);
        }
    }

    return { resolve };
}

function collectCandidates(css: string): Map<string, Candidate[]> {
    const candidatesByProperty = new Map<string, Candidate[]>();
    let order = 0;
    for (const rule of parse(css).nodes.filter(isRule)) {
        const selectors = rule.selectors
            .map(parseSelector)
            .filter((compounds): compounds is string[][] => compounds !== null);
        for (const declaration of rule.nodes.filter(isDeclaration)) {
            order += 1;
            const candidates = candidatesByProperty.get(declaration.prop) ?? [];
            for (const compounds of selectors) {
                candidates.push({
                    compounds,
                    specificity: compounds.flat().length,
                    isImportant: declaration.important === true,
                    order,
                    value: declaration.value,
                });
            }
            candidatesByProperty.set(declaration.prop, candidates);
        }
    }
    return candidatesByProperty;
}

function isRule(node: ChildNode): node is Rule {
    return node.type === "rule";
}

function isDeclaration(node: ChildNode): node is Declaration {
    return node.type === "decl";
}

function parseSelector(selector: string): string[][] | null {
    const compounds = selector.trim().split(/\s+/);
    if (!compounds.every((compound) => COMPOUND_PATTERN.test(compound))) {
        return null;
    }
    return compounds.map((compound) => (compound === ":root" ? [compound] : (compound.match(CLASS_PATTERN) ?? [])));
}

function matches(compounds: string[][], chain: ElementChain): boolean {
    const [element, ...ancestors] = chain;
    if (!isSubset(compounds[compounds.length - 1], element)) {
        return false;
    }
    let ancestorIndex = 0;
    for (const compound of compounds.slice(0, -1).reverse()) {
        while (ancestorIndex < ancestors.length && !isSubset(compound, ancestors[ancestorIndex])) {
            ancestorIndex += 1;
        }
        if (ancestorIndex === ancestors.length) {
            return false;
        }
        ancestorIndex += 1;
    }
    return true;
}

function isSubset(compound: string[], element: string[]): boolean {
    return compound.every((part) => element.includes(part));
}

function pickWinner(candidates: Candidate[]): Candidate | undefined {
    return candidates.reduce<Candidate | undefined>(
        (winner, candidate) => (!winner || outranks(candidate, winner) ? candidate : winner),
        undefined
    );
}

function outranks(candidate: Candidate, other: Candidate): boolean {
    if (candidate.isImportant !== other.isImportant) {
        return candidate.isImportant;
    }
    if (candidate.specificity !== other.specificity) {
        return candidate.specificity > other.specificity;
    }
    return candidate.order > other.order;
}

function findClosingParenthesis(text: string, openIndex: number): number {
    let depth = 0;
    for (let index = openIndex; index < text.length; index++) {
        if (text[index] === "(") {
            depth += 1;
        } else if (text[index] === ")") {
            depth -= 1;
            if (depth === 0) {
                return index;
            }
        }
    }
    throw new Error(`Unbalanced parentheses in ${text}`);
}

function splitVariableArguments(text: string): [string, string | undefined] {
    const comma = text.indexOf(",");
    return comma === -1 ? [text.trim(), undefined] : [text.slice(0, comma).trim(), text.slice(comma + 1).trim()];
}

function describeChain(chain: ElementChain): string {
    return [...chain]
        .reverse()
        .map((element) => element.join(""))
        .join(" ");
}
