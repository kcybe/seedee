import { Link, useRouter, type ErrorComponentProps } from '@tanstack/react-router';
import type { ComponentType } from 'react';
import { useDevice } from '~/lib/keeping';
import { useLive } from '~/lib/live';
import { link } from '~/lib/server';
import { useThere } from '~/lib/use';
import { Empty } from './discs';

// Stands in for a page that couldn't be loaded.
export function Trouble({ error, reset }: ErrorComponentProps) {
  const router = useRouter(), { up } = useLive(link);
  useThere('shown'); // it can be all there is
  if (!up) return <Away />;
  return <Empty title="That didn’t load" text={(error as Error).message}><button className="cta" type="button" onClick={() => { reset(); router.invalidate(); }}>Try again</button></Empty>;
}
function Away() {
  const { discs } = useDevice();
  return <Empty title="No connection" text={`This page needs the server, which can’t be reached right now.${discs ? ' The discs on this device still play.' : ''}`}><Link className="cta" to="/collection">Open the collection</Link></Empty>;
}
// A page on which nothing works without the server. It makes way when that goes away, and comes back with it.
export const online = (Page: ComponentType) => function Online() { return useLive(link).up ? <Page /> : <Away />; };
