'use client';

import { useEffect } from 'react';

export default function DevelopersError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Developers page error:', error);
  }, [error]);

  return (
    <main id="main" className="flex min-h-[60vh] items-center justify-center px-4">
      <div role="alert" className="w-full max-w-md rounded-sm border border-border p-8 text-center">
        <h1 className="mb-2 text-xl font-bold">This page did not load</h1>
        <p className="mb-6 text-sm text-muted-foreground">
          Something went wrong. Try again, or email contact@unite-group.in.
        </p>
        <div className="flex flex-col gap-3">
          <button
            type="button"
            onClick={reset}
            className="w-full rounded-sm bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
          >
            Try again
          </button>
          <a href="/" className="w-full rounded-sm border border-border px-4 py-2 text-sm font-medium">
            Back to home
          </a>
        </div>
      </div>
    </main>
  );
}
