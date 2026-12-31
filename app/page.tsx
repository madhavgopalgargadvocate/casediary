import { redirect } from 'next/navigation';
import { Ledger } from '@/components/Ledger';
import { getProfile, getRole } from '@/lib/auth';
import { getLook } from '@/lib/look';
import { casesFor, getCourts, getPurposes, getSpellings, getStars } from '@/lib/data';

// A check on eCourts can take half a minute.
export const maxDuration = 60;

export default async function Page() {
  const role = await getRole();
  if (!role) redirect('/login');
  const [cases, profile, courts, purposes, stars, spellings] = await Promise.all([casesFor(role), getProfile(role), getCourts(), getPurposes(), getStars(), getSpellings()]);
  const { lang, theme } = await getLook();
  return <Ledger lang={lang} theme={theme} initialSpellings={spellings} initial={cases} initialCourts={courts} initialPurposes={purposes} initialStars={stars} profile={profile} alertKey={process.env.VAPID_PUBLIC_KEY ?? ''}
    version={process.env.VERCEL_DEPLOYMENT_ID ?? ''} />;
}
