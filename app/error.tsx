"use client";
export default function ErrorBoundary({ reset }: { reset: () => void }) {
  return (
    <div className="veil">
      <article>
        <h2>Mission stopped</h2>
        <p>The game hit an unexpected error.</p>
        <button className="cta" onClick={reset}>
          Try again
        </button>
      </article>
    </div>
  );
}
