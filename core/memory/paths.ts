// Skye memory paths — .skye/memory under project root (vendor-free).
import { join } from "node:path";
export function isAutoMemoryEnabled(): boolean { return process.env.SKYE_MEMORY !== "off"; }
export function getMemoryBaseDir(projectRoot: string): string { return process.env.SKYE_MEMORY_DIR ?? join(projectRoot, ".skye", "memory"); }
export function getAutoMemPath(projectRoot: string): string { return getMemoryBaseDir(projectRoot); }
export function getAutoMemEntrypoint(projectRoot: string): string { return join(getAutoMemPath(projectRoot), "MEMORY.md"); }
export function isAutoMemPath(p: string, projectRoot: string): boolean { return p.startsWith(getAutoMemPath(projectRoot)); }
