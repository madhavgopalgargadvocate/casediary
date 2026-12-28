import { redirect } from 'next/navigation';
import { isConfigured, isSignedIn } from '@/lib/auth';
import { LoginForm } from './LoginForm';

export default async function LoginPage() {
  if (await isSignedIn()) redirect('/');
  return (
    <main className="login">
      <img src="/icon-192.png" alt="" width={72} height={72} />
      <h1>Case Ledger</h1>
      {(await isConfigured()) ? (
        <LoginForm />
      ) : (
        <p>Setup is not finished. Add a 6-digit APP_PIN and a SESSION_SECRET, then restart.</p>
      )}
    </main>
  );
}
