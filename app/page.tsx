import { redirect } from 'next/navigation';
import { Ledger } from '@/components/Ledger';
import { isSignedIn } from '@/lib/auth';
import { getCases } from '@/lib/data';

export default async function Page() {
  if (!(await isSignedIn())) redirect('/login');
  return <Ledger initial={await getCases()} owner={process.env.OWNER_NAME?.trim() ?? ''} />;
}
