import { Link, createFileRoute, useNavigate } from '@tanstack/react-router';
import { useEffect } from 'react';
import { Empty, Job } from '~/components/discs';
import { Picture } from '~/components/Looks';
import { keep, tryOn } from '~/lib/look';
import { readLook, type Look } from '~/lib/looks';

export const Route = createFileRoute('/look/$code')({ component: LookPage });

// A look somebody passed on. It is only tried on until whoever opened it says yes.
function LookPage() {
  const look = readLook(Route.useParams().code);
  return (
    <>
      <title>A look for you · Seedee</title>
      {look ? <Given look={look} /> : <Empty title="No look here" text="The link or code isn’t complete. Ask for it again."><Link className="cta" to="/">Back to the shelf</Link></Empty>}
    </>
  );
}
function Given({ look }: { look: Look }) {
  const navigate = useNavigate();
  useEffect(() => { tryOn(look); return () => tryOn(null); }, [look.code]);
  return (
    <div className="given">
      <Picture look={look} />
      <h1>A look for you</h1>
      <p>{look.code === look.theme ? look.name : `${look.name}, with changes`}</p>
      <div className="buttons">
        <Job className="cta" job={async () => { await keep(look); await navigate({ to: '/' }); }}>Use this look</Job>
        <Link className="cta quiet" to="/">Not now</Link>
      </div>
    </div>
  );
}
