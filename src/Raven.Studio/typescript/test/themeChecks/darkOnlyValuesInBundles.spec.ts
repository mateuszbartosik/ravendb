import { createDarkOnlyValuesCheck, type DarkOnlyValuesCheck } from "./darkOnlyValues";
import { BUNDLE_COMPILE_TIMEOUT_MS, BUNDLES, disposeScssCompiler, THEMES } from "./scssCompiler";

let check: DarkOnlyValuesCheck;

beforeAll(() => {
    check = createDarkOnlyValuesCheck();
});

afterAll(() => {
    check.remove();
    disposeScssCompiler();
});

describe("Dark-only values in the theme bundles", () => {
    it.each(THEMES)(
        "bs5-styles-%s.scss follows its theme",
        (theme) => {
            check.expectToFollowTheme(BUNDLES[theme], [theme]);
        },
        BUNDLE_COMPILE_TIMEOUT_MS
    );
});
