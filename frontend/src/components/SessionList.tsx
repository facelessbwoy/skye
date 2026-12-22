export function SessionList({ sessions, currentId, onSelect, onNew, onDelete }: {
  sessions: string[];
  currentId: string | null;
  onSelect: (id: string) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
}) {
  return (
    <aside className="session-list">
      <button type="button" className="primary" onClick={onNew}>+ New session</button>
      <ul>
        {sessions.map((id) => (
          <li key={id} className={id === currentId ? "active" : ""}>
            <button type="button" className="session-item" onClick={() => onSelect(id)}>{id.slice(0, 8)}…</button>
            <button type="button" className="session-delete" title="Delete session" onClick={() => onDelete(id)}>×</button>
          </li>
        ))}
        {sessions.length === 0 && <li className="empty">No sessions yet</li>}
      </ul>
    </aside>
  );
}
