import { redirect } from 'next/navigation';
import { Ledger } from '@/components/Ledger';
import { getProfile, isSignedIn } from '@/lib/auth';
import { getCases } from '@/lib/data';

// A check on eCourts can take half a minute.
export const maxDuration = 60;

export default async function Page() {
  if (!(await isSignedIn())) redirect('/login');
  const [cases, profile] = await Promise.all([getCases(), getProfile()]);
  return <Ledger initial={cases} profile={profile} alertKey={process.env.VAPID_PUBLIC_KEY ?? ''} />;
}
