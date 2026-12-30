import { redirect } from 'next/navigation';
import { Ledger } from '@/components/Ledger';
import { getProfile, getRole } from '@/lib/auth';
import { casesFor, getCourts, getPurposes } from '@/lib/data';

// A check on eCourts can take half a minute.
export const maxDuration = 60;

export default async function Page() {
  const role = await getRole();
  if (!role) redirect('/login');
  const [cases, profile, courts, purposes] = await Promise.all([casesFor(role), getProfile(role), getCourts(), getPurposes()]);
  return <Ledger initial={cases} initialCourts={courts} initialPurposes={purposes} profile={profile} alertKey={process.env.VAPID_PUBLIC_KEY ?? ''}
    version={process.env.VERCEL_DEPLOYMENT_ID ?? ''} />;
}
