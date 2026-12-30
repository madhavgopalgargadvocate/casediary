import { redirect } from 'next/navigation';
import { Ledger } from '@/components/Ledger';
import { getProfile, getRole } from '@/lib/auth';
import { casesFor, getCourts, getPurposes, getStars } from '@/lib/data';

// A check on eCourts can take half a minute.
export const maxDuration = 60;

export default async function Page() {
  const role = await getRole();
  if (!role) redirect('/login');
  const [cases, profile, courts, purposes, stars] = await Promise.all([casesFor(role), getProfile(role), getCourts(), getPurposes(), getStars()]);
  return <Ledger initial={cases} initialCourts={courts} initialPurposes={purposes} initialStars={stars} profile={profile} alertKey={process.env.VAPID_PUBLIC_KEY ?? ''}
    version={process.env.VERCEL_DEPLOYMENT_ID ?? ''} />;
}
