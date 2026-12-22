import { CloseIcon } from "./icons.js";

export function SessionList({ sessions, currentId, open, onSelect, onNew, onDelete, onClose }: {
  sessions: string[];
  currentId: string | null;
  open: boolean;
  onSelect: (id: string) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}) {
  return (
    <>
      {open && <div className="drawer-scrim" onClick={onClose} />}
      <aside className={`session-list${open ? " open" : ""}`}>
        <button
          type="button"
          className="primary btn-primary"
          style={{ marginTop: 0 }}
          onClick={() => {
            onNew();
            onClose();
          }}
        >
          + New session
        </button>
        <ul>
          {sessions.map((id) => (
            <li key={id} className={id === currentId ? "active" : ""}>
              <button
                type="button"
                className="session-item"
                onClick={() => {
                  onSelect(id);
                  onClose();
                }}
              >
                {id.slice(0, 8)}…
              </button>
              <button type="button" className="session-delete" title="Delete session" onClick={() => onDelete(id)}>
                <CloseIcon />
              </button>
            </li>
          ))}
          {sessions.length === 0 && <li className="empty">No sessions yet</li>}
        </ul>
      </aside>
    </>
  );
}
