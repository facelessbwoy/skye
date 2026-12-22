// Skye task types + lifecycle (from tasks/types.ts, local-only subset).
import { randomUUID } from "node:crypto";

export type TaskType = "local_bash" | "local_agent" | "local_workflow" | "monitor" | "dream";
export type TaskStatus = "queued" | "running" | "completed" | "failed" | "cancelled";
export type Task = { id: string; type: TaskType; status: TaskStatus; payload: Record<string, unknown>; createdAt: number; updatedAt: number; result?: unknown; error?: string };
export const TASK_PREFIXES: Record<TaskType, string> = { local_bash: "lsh", local_agent: "lag", local_workflow: "lwf", monitor: "mon", dream: "drm" };
export function generateTaskId(type: TaskType): string { return `${TASK_PREFIXES[type]}-${randomUUID().replace(/-/g, "").slice(0, 10)}`; }
export function createTask(type: TaskType, payload: Record<string, unknown>): Task { const now = Date.now(); return { id: generateTaskId(type), type, status: "queued", payload, createdAt: now, updatedAt: now }; }
