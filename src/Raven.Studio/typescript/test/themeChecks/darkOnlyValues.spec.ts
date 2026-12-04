import { createDarkOnlyValuesCheck, type DarkOnlyValuesCheck } from "./darkOnlyValues";
import { disposeScssCompiler, STYLESHEET_COMPILE_TIMEOUT_MS, THEMES, toStudioPath } from "./scssCompiler";
import { createScssProbes, type ScssProbes } from "./scssProbes";
import { findSharedStylesheets } from "./sharedStylesheets";

const { stylesheets, unresolved } = findSharedStylesheets();
let check: DarkOnlyValuesCheck;

beforeAll(() => {
    check = createDarkOnlyValuesCheck();
});

afterAll(() => {
    check.remove();
    disposeScssCompiler();
});

describe("Dark-only values", () => {
    it("finds every stylesheet imported from TypeScript", () => {
        expect(unresolved).toEqual([]);
        expect(stylesheets.map(toStudioPath)).toContain(
            "typescript/components/pages/database/tasks/ongoingTasks/AddNewOngoingTask.scss"
        );
    });

    it.each(stylesheets.map((file) => [toStudioPath(file), file]))(
        "%s follows the theme",
        (_name, file) => {
            check.expectToFollowTheme(file, THEMES);
        },
        STYLESHEET_COMPILE_TIMEOUT_MS
    );
});

describe("Dark-only values in probe stylesheets", () => {
    let probes: ScssProbes;

    beforeAll(() => {
        probes = createScssProbes();
    });

    afterAll(() => {
        probes.remove();
    });

    it(
        "reports a compile-time color with the token to use",
        () => {
            const file = probes.write('@use "Content/scss/colors";\n.probe { color: colors.$text-muted-color; }\n');
            expect(() => check.expectToFollowTheme(file, THEMES)).toThrow(
                "Stuck on the Dark value. Use colors.$text-muted-var."
            );
        },
        STYLESHEET_COMPILE_TIMEOUT_MS
    );

    it(
        "passes a -var token",
        () => {
            const file = probes.write('@use "Content/scss/colors";\n.probe { color: colors.$text-muted-var; }\n');
            expect(() => check.expectToFollowTheme(file, THEMES)).not.toThrow();
        },
        STYLESHEET_COMPILE_TIMEOUT_MS
    );

    it(
        "fails a stylesheet that loads wwwroot/Content/scss directly",
        () => {
            const file = probes.write(
                '@use "wwwroot/Content/scss/colors";\n.probe { color: colors.$text-muted-color; }\n'
            );
            expect(() => check.expectToFollowTheme(file, THEMES)).toThrow(
                'it loads wwwroot/Content/scss/_colors.scss directly, so the check sees only the Dark values. Use @use "Content/scss/colors".'
            );
        },
        STYLESHEET_COMPILE_TIMEOUT_MS
    );
});
