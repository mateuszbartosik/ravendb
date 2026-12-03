export interface Rgba {
    r: number;
    g: number;
    b: number;
    a: number;
}

const NUMBER = String.raw`\d*\.?\d+`;
const ALPHA = String.raw`${NUMBER}%?`;
const HEX = String.raw`#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{3,4})(?![\w-])`;
const COMMA_RGB = String.raw`rgba?\(\s*(${NUMBER})\s*,\s*(${NUMBER})\s*,\s*(${NUMBER})\s*(?:,\s*(${ALPHA})\s*)?\)`;
const SPACE_RGB = String.raw`rgba?\(\s*(${NUMBER})\s+(${NUMBER})\s+(${NUMBER})\s*(?:\/\s*(${ALPHA})\s*)?\)`;
const KEYWORD = String.raw`(?<![\w-])(?:white|black|transparent)(?![\w-])`;

export const COLOR_PATTERN = new RegExp([HEX, COMMA_RGB, SPACE_RGB, KEYWORD].join("|"), "gi");

const HEX_COLOR = new RegExp(`^${HEX}$`, "i");
const RGB_COLOR = new RegExp(`^(?:${COMMA_RGB}|${SPACE_RGB})$`, "i");

const KEYWORD_COLORS = new Map<string, Rgba>([
    ["white", { r: 255, g: 255, b: 255, a: 1 }],
    ["black", { r: 0, g: 0, b: 0, a: 1 }],
    ["transparent", { r: 0, g: 0, b: 0, a: 0 }],
]);

export function parseColor(text: string): Rgba {
    const color = parseHex(text) ?? parseRgb(text) ?? KEYWORD_COLORS.get(text.toLowerCase());
    if (!color) {
        throw new Error(`Not a colour: ${text}`);
    }
    return { ...color };
}

export function toHex({ r, g, b, a }: Rgba): string {
    const channels = a < 1 ? [r, g, b, a * 255] : [r, g, b];
    return `#${channels.map((channel) => Math.round(channel).toString(16).padStart(2, "0")).join("")}`;
}

export function contrastRatio(first: Rgba, second: Rgba): number {
    const firstLuminance = relativeLuminance(first);
    const secondLuminance = relativeLuminance(second);
    return (Math.max(firstLuminance, secondLuminance) + 0.05) / (Math.min(firstLuminance, secondLuminance) + 0.05);
}

function parseHex(text: string): Rgba | null {
    if (!HEX_COLOR.test(text)) {
        return null;
    }
    const digits = text.slice(1);
    const fullDigits = digits.length <= 4 ? [...digits].map((digit) => digit + digit).join("") : digits;
    const [r, g, b, a = 255] = (fullDigits.match(/../g) ?? []).map((pair) => parseInt(pair, 16));
    return { r, g, b, a: a / 255 };
}

function parseRgb(text: string): Rgba | null {
    const match = RGB_COLOR.exec(text);
    if (!match) {
        return null;
    }
    const [r, g, b, alpha] = match.slice(1).filter((group) => group !== undefined);
    return { r: Number(r), g: Number(g), b: Number(b), a: alpha === undefined ? 1 : parseAlpha(alpha) };
}

function parseAlpha(alpha: string): number {
    return alpha.endsWith("%") ? Number(alpha.slice(0, -1)) / 100 : Number(alpha);
}

function relativeLuminance(color: Rgba): number {
    if (color.a < 1) {
        throw new Error(`Translucent colour: ${toHex(color)}`);
    }
    const [r, g, b] = [color.r, color.g, color.b].map((channel) => {
        const value = channel / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
