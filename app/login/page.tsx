import { redirect } from 'next/navigation';
import { getRole, isConfigured } from '@/lib/auth';
import { getLook } from '@/lib/look';
import { LoginForm } from './LoginForm';

export default async function LoginPage() {
  if (await getRole()) redirect('/');
  const { lang } = await getLook();
  return (
    <main className="login">
      <img src="/icon-192.png" alt="" width={72} height={72} />
      <h1>{lang === 'hi' ? 'केस डायरी' : 'Case Diary'}</h1>
      {(await isConfigured()) ? (
        <LoginForm lang={lang} />
      ) : (
        <p>Setup is not finished. Add a 6-digit APP_PIN and a SESSION_SECRET, then restart.</p>
      )}
    </main>
  );
}
