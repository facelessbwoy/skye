import { useState } from "react";
export function Composer({ onSend }: { onSend: (prompt: string) => void }) { const [v, setV] = useState(""); return (<form onSubmit={(e) => { e.preventDefault(); if (v.trim()) { onSend(v); setV(""); } }}><input value={v} onChange={(e) => setV(e.target.value)} placeholder="Ask Skye…" /><button type="submit">Send</button></form>); }
