import fs from "fs";
import os from "os";
import path from "path";

export interface ScssProbes {
    dir: string;
    write(source: string): string;
    remove(): void;
}

export function createScssProbes(): ScssProbes {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "scss-probes-"));
    let count = 0;
    return {
        dir,
        write(source) {
            count += 1;
            const file = path.join(dir, `probe-${count}.scss`);
            fs.writeFileSync(file, source);
            return file;
        },
        remove() {
            fs.rmSync(dir, { recursive: true, force: true });
        },
    };
}
