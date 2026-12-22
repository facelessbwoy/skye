import type { PermissionRequestEvent } from "../../../shared/types.js";

export function PermissionDialog({ request, onResolve }: { request: PermissionRequestEvent; onResolve: (behavior: "allow" | "deny") => void }) {
  return (
    <dialog open className="permission-dialog">
      <h2>Permission required</h2>
      <p>
        <strong>{request.toolName}</strong> wants to run:
      </p>
      <pre>{JSON.stringify(request.input, null, 2)}</pre>
      <div className="permission-actions">
        <button type="button" onClick={() => onResolve("deny")}>Deny</button>
        <button type="button" className="primary" onClick={() => onResolve("allow")}>Allow</button>
      </div>
    </dialog>
  );
}
