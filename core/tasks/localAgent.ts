// Skye local background tasks — in-process queue (from tasks/*).
import type { Task } from "./task.js";
import { createTask } from "./task.js";

export type TaskRunner = (task: Task) => Promise<unknown>;
export class TaskQueue {
  private tasks = new Map<string, Task>();
  private runners = new Map<string, TaskRunner>();
  private queue: Promise<void> = Promise.resolve();
  register(type: string, runner: TaskRunner): void { this.runners.set(type, runner); }
  async enqueue(type: Task["type"], payload: Record<string, unknown>): Promise<Task> {
    const task = createTask(type, payload);
    this.tasks.set(task.id, task);
    const runner = this.runners.get(type);
    if (runner) {
      this.queue = this.queue.then(async () => {
        task.status = "running"; task.updatedAt = Date.now();
        try { task.result = await runner(task); task.status = "completed"; } catch (e) { task.status = "failed"; task.error = String(e); }
        task.updatedAt = Date.now();
      });
    }
    return task;
  }
  get(id: string): Task | undefined { return this.tasks.get(id); }
  list(): Task[] { return [...this.tasks.values()]; }
}
