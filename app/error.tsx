'use client';

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="login">
      <h1>Could not open your cases</h1>
      <p>Your entries are safe. Check the internet connection, then try again.</p>
      <button className="button light" onClick={reset}>Try again</button>
    </main>
  );
}
