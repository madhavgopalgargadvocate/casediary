export const dynamic = 'force-dynamic';

/** Lets an app that is still open on a phone notice that a newer version is online. */
export function GET() {
  return new Response(process.env.VERCEL_DEPLOYMENT_ID ?? '', { headers: { 'Cache-Control': 'no-store' } });
}
