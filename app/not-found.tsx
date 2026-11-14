import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#0b0f17] text-slate-100 p-6 text-center">
      <h1 className="text-2xl font-bold tracking-wide text-amber-400">404 — Sector Not Found</h1>
      <p className="text-sm text-slate-400 mt-2 max-w-md">
        The requested tactical sector could not be located.
      </p>
      <Link
        href="/"
        className="mt-6 px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs rounded-lg transition-colors"
      >
        Return to Arena
      </Link>
    </div>
  );
}
