import { Link, createFileRoute } from '@tanstack/react-router';
import { useLayoutEffect, useMemo } from 'react';
import { Empty, Faces, Grid, artistAndYear, count } from '~/components/discs';
import { AddMusic } from '~/components/AddMusic';
import { View } from '~/components/View';
import { useDiscsHere } from '~/lib/keeping';
import { useLive } from '~/lib/live';
import { link } from '~/lib/server';
import { useCollection } from '~/lib/use';

export const Route = createFileRoute('/collection')({ component: CollectionPage });

function CollectionPage() {
  const own = useCollection(), { shown, artists } = own, here = useDiscsHere(), { up } = useLive(link);
  useLayoutEffect(() => own.renew(), [own]); // before it is seen, and not again while it is
  const discs = useMemo(() => [...shown], [own.version]); // the collection's own array stays the same whatever is in it
  const faces = useMemo(() => <Faces id="faces" people={artists} />, [artists]);
  if (!own.discs.length) return <><title>Collection · Seedee</title><Empty title="Your collection is empty" text="Discs you add in the store are kept here and on your shelf."><Link className="cta" to="/store">Open the store</Link><AddMusic /></Empty></>;
  return (
    <>
      <title>Collection · Seedee</title>
      <header className="head">
        <div><h1>Collection</h1><p>{shown.length < own.discs.length ? `${shown.length} of ${count(own.discs.length, 'disc')}` : count(own.discs.length, 'disc')}{(here > 0 || !up) && `, ${here || 'none'} on this device`}</p></div>
        <div className="tools"><AddMusic /><View /></div>
      </header>
      {shown.length ? <>{faces}<Grid discs={discs} sub={artistAndYear} owned /></>
        : <Empty title="Press the heart on a disc you love" text="Your favourites are kept here."><button className="cta" onClick={() => own.see({ show: 'all' })}>Show all discs</button></Empty>}
    </>
  );
}
