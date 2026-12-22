// Minimal Bun runtime subset for Node (hash/which/spawn/file) — source files
// guard optional Bun APIs with typeof checks; this covers the unguarded calls.
import { createHash } from 'node:crypto';
import { spawn as nodeSpawn } from 'node:child_process';
import { accessSync, constants, readFileSync, statSync } from 'node:fs';
import { delimiter, join as joinPath } from 'node:path';

const g = globalThis as typeof globalThis & { Bun?: any };
if (typeof g.Bun === 'undefined') {
  g.Bun = {
    hash(content: string | Uint8Array): number {
      const h = createHash('sha256').update(content as any).digest();
      return h.readUInt32LE(0);
    },
    which(cmd: string): string | null {
      const path = process.env.PATH ?? '';
      for (const dir of path.split(delimiter)) {
        try {
          const p = joinPath(dir, cmd);
          accessSync(p, constants.X_OK);
          return p;
        } catch {
          /* continue */
        }
      }
      return null;
    },
    spawn: nodeSpawn,
    file(path: string) {
      return {
        exists(): boolean {
          try {
            statSync(path);
            return true;
          } catch {
            return false;
          }
        },
        text(): Promise<string> {
          return readFileSync(path, 'utf8') as any;
        },
        size: (() => {
          try {
            return statSync(path).size;
          } catch {
            return 0;
          }
        })(),
      };
    },
  };
}
export {};
