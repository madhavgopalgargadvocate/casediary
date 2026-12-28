import { redirect } from 'next/navigation';
import { Ledger } from '@/components/Ledger';
import { isSignedIn, ownerName } from '@/lib/auth';
import { getCases } from '@/lib/data';

export default async function Page() {
  if (!(await isSignedIn())) redirect('/login');
  const [cases, owner] = await Promise.all([getCases(), ownerName()]);
  return <Ledger initial={cases} name={owner} />;
}
