import { Link, createFileRoute } from '@tanstack/react-router';
import { Bones, Faces, Section, Some, artistAndYear } from '~/components/discs';
import { MadeForYou, findMixes } from '~/components/discovery';
import { online } from '~/components/Trouble';
import { getFront } from '~/lib/api';
import { touchFeed } from '~/lib/feed';
import { forMembers } from '~/lib/members';
import { useCollection, useUser } from '~/lib/use';

const Head = () => <><title>Store · Seedee</title><header className="head"><h1>Store</h1>{useUser() && <Link className="cta quiet" to="/store/feed" onClick={touchFeed}>Discover new songs</Link>}</header></>;

export const Route = createFileRoute('/store')({
  loader: async (page) => {
    await forMembers(page);
    const mixes = (await page.parentMatchPromise).loaderData?.user ? findMixes() : null; // comes in when it is there
    return { ...await getFront(), mixes };
  },
  pendingComponent: () => <><Head /><Bones n={12} /></>,
  component: online(StorePage),
});

function StorePage() {
  const { yours, discs, artists, own, fresh, mixes } = Route.useLoaderData(), empty = !useCollection().discs.length;
  return (
    <>
      <Head />
      {mixes && !empty && <MadeForYou mixes={mixes} />}
      {fresh.length > 0 && <Section title="New from your artists"><Some discs={fresh} n={6} sub={artistAndYear} /></Section>}
      {discs.length > 0 && <Section title={yours ? 'More from your artists' : 'Good places to start'}><Some discs={discs} n={6} sub={artistAndYear} /></Section>}
      {artists.length > 0 && <Section title="Artists you might like"><Faces people={artists} /></Section>}
      {own.length > 0 && <Section title="In your music folder"><Some discs={own} n={6} sub={artistAndYear} /></Section>}
    </>
  );
}
