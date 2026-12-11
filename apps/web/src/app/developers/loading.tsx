export default function DevelopersLoading() {
  return (
    <main id="main" className="flex min-h-[60vh] items-center justify-center" aria-busy="true">
      <p role="status" className="text-sm text-muted-foreground">Loading...</p>
    </main>
  );
}
