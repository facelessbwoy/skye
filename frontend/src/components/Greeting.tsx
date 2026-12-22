function timeGreeting(): string {
  const h = new Date().getHours();
  if (h < 5) return "Good night";
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

export function Greeting() {
  return (
    <div className="chat-intro">
      <div>
        <h2 className="greeting-title">{timeGreeting()}</h2>
        <p className="greeting-sub">What should Skye work on?</p>
      </div>
    </div>
  );
}
