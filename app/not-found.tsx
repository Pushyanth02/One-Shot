import Link from "next/link";
export default function NotFound() {
  return (
    <main className="veil">
      <article>
        <h2>Off the map</h2>
        <p>There’s no mission here.</p>
        <Link className="cta" href="/">
          Main menu
        </Link>
      </article>
    </main>
  );
}
