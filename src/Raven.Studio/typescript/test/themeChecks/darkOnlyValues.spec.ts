import { createDarkOnlyValuesCheck, type DarkOnlyValuesCheck } from "./darkOnlyValues";
import { disposeScssCompiler, STYLESHEET_COMPILE_TIMEOUT_MS, THEMES, toStudioPath } from "./scssCompiler";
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
