'use client';

import React from 'react';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & {digest?: string};
  reset: () => void;
}) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen flex flex-col items-center justify-center bg-[#0b0f17] text-slate-100 p-6 text-center">
        <h2 className="text-xl font-bold text-amber-400">Simulation Reset Required</h2>
        <p className="text-xs text-slate-400 mt-2 max-w-md">
          {error?.message || 'A root error occurred.'}
        </p>
        <button
          onClick={() => reset()}
          className="mt-5 px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs rounded-lg transition-colors cursor-pointer"
        >
          Restart Arena
        </button>
      </body>
    </html>
  );
}
