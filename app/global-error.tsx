"use client";
export default function GlobalError({ reset }: { reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ background: "#0c111a", color: "white", padding: "10%" }}>
        <h2>One Shot couldn’t load</h2>
        <button onClick={reset}>Try again</button>
      </body>
    </html>
  );
}
