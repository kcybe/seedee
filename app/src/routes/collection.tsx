import { Link, createFileRoute, useElementScrollRestoration } from '@tanstack/react-router';
import { startTransition, useEffect, useMemo, useState } from 'react';
import { Empty, Faces, Grid, artistAndYear, count } from '~/components/discs';
import { AddMusic } from '~/components/AddMusic';
import { View } from '~/components/View';
import { useDiscsHere } from '~/lib/keeping';
import { useLive } from '~/lib/live';
import { link } from '~/lib/server';
import { useCollection } from '~/lib/use';

export const Route = createFileRoute('/collection')({ component: CollectionPage });

// Hundreds of tiles take a moment, so what fits in the window comes first and the rest right after it. Until then
// their place is kept, so that the page is as long as it will be.
const fits = () => Math.ceil(Math.min(innerWidth, 1240) * innerHeight / 30_000); // about half as many again as there is room for
const reserve = (n: number) => (box: HTMLDivElement) => {
  const grid = box.firstElementChild!, seen = new ResizeObserver(() => {
    const { gridTemplateColumns: columns, gridTemplateRows: rows, rowGap } = getComputedStyle(grid), gap = parseFloat(rowGap);
    box.style.minHeight = `${Math.ceil(n / columns.split(' ').length) * (parseFloat(rows) + gap) - gap}px`;
  });
  seen.observe(grid);
  return () => { seen.disconnect(); box.style.minHeight = ''; };
};

function CollectionPage() {
  const own = useCollection(), { shown, artists } = own, here = useDiscsHere(), { up } = useLive(link), n = fits();
  const back = [useElementScrollRestoration({ id: 'sheet' })?.scrollY, useElementScrollRestoration({ id: 'faces' })?.scrollX].some(Boolean), [all, setAll] = useState(back || shown.length < 2 * n); // back where somebody was, it has to be there at once
  useEffect(() => { startTransition(() => setAll(true)); }, []); // not `useDeferredValue`: that begins anew each time the page is drawn again, and may never get there
  const faces = useMemo(() => <Faces id="faces" people={all ? artists : artists.slice(0, n)} />, [artists, all, n]), place = useMemo(() => (all ? undefined : reserve(shown.length)), [all, shown.length]);
  if (!own.discs.length) return <><title>Collection · Seedee</title><Empty title="Your collection is empty" text="Discs you add in the store are kept here and on your shelf."><Link className="cta" to="/store">Open the store</Link><AddMusic /></Empty></>;
  return (
    <>
      <title>Collection · Seedee</title>
      <header className="head">
        <div><h1>Collection</h1><p>{shown.length < own.discs.length ? `${shown.length} of ${count(own.discs.length, 'disc')}` : count(own.discs.length, 'disc')}{(here > 0 || !up) && `, ${here || 'none'} on this device`}</p></div>
        <div className="tools"><AddMusic /><View /></div>
      </header>
      {shown.length ? <>{faces}<div ref={place}><Grid discs={all ? shown : shown.slice(0, n)} sub={artistAndYear} owned /></div></>
        : <Empty title="Press the heart on a disc you love" text="Your favourites are kept here."><button className="cta" onClick={() => own.see({ show: 'all' })}>Show all discs</button></Empty>}
    </>
  );
}
