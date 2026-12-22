import type { SessionEvent } from "../../../shared/types.js";
export function MessageList({ events }: { events: SessionEvent[] }) { return (<ul>{events.map((e, i) => (<li key={i}><pre>{JSON.stringify(e, null, 2)}</pre></li>))}</ul>); }
