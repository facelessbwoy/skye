import type { PendingPermission } from "../api.js";

export function PermissionDialog({ pending, onResolve }: { pending: PendingPermission; onResolve: (behavior: "allow" | "deny") => void }) {
  return (
    <dialog open className="permission-dialog">
      <h2>Permission required</h2>
      <p>
        <strong>{pending.toolName}</strong> wants to run:
      </p>
      <pre>{JSON.stringify(pending.input, null, 2)}</pre>
      <div className="permission-actions">
        <button type="button" onClick={() => onResolve("deny")}>Deny</button>
        <button type="button" className="primary" onClick={() => onResolve("allow")}>Allow</button>
      </div>
    </dialog>
  );
}
