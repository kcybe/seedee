import { Link, createFileRoute, redirect, useNavigate, useRouter } from '@tanstack/react-router';
import { Avatar } from '~/components/Avatar';
import { AppSwitches } from '~/components/Desktop';
import { KeepAll, Space } from '~/components/Device';
import { useDiscsHere } from '~/lib/keeping';
import { Job, count } from '~/components/discs';
import { Looks } from '~/components/Looks';
import { Scrobblers } from '~/components/Scrobbling';
import { Form, Row, Rows, Switch } from '~/components/settings';
import { Version } from '~/components/Update';
import { changePassword, deleteAccount, getScrobbling, letOthersIn, rename, signOut } from '~/lib/api';
import { openFolder } from '~/lib/here';
import { clearHistory, forgetWaiting, settle } from '~/lib/listening';
import { prefer, usePreferences } from '~/lib/preferences';
import { HERE, forgetServer, isApp, link, server } from '~/lib/server';
import { say, useCollection, useServerInfo, useUser } from '~/lib/use';

export const Route = createFileRoute('/account')({
  loader: async ({ parentMatchPromise }) => {
    if (!(await parentMatchPromise).loaderData?.user) throw redirect({ to: '/sign-in', search: { next: '/account' } });
    return link.now.up ? getScrobbling().catch(() => null) : null; // without an answer those rows aren't shown
  },
  staleTime: 0, // whether plays get through can have changed since last time
  component: AccountPage,
});

function AccountPage() {
  const here = useDiscsHere(), user = useUser(), info = useServerInfo(), { sounds, even, history, skipAi } = usePreferences(), discs = useCollection().discs.length, router = useRouter(), navigate = useNavigate(), scrobbling = Route.useLoaderData();
  const scrobbles = !!(scrobbling?.listenbrainz || scrobbling?.lastfm);
  if (!user) return null; // on the way out
  const leave = async () => { await navigate({ to: '/' }); router.clearCache(); await router.invalidate({ sync: true }); };
  const goodbye = async () => { await settle(); await signOut(); await leave(); };
  const fresh = () => router.invalidate({ filter: (r) => r.routeId === '/store' }); // its mixes were made with what it was before
  return (
    <>
      <title>Account · Seedee</title>
      <header className="artist account">
        <Avatar name={user.name} />
        <div><h1>{user.name}</h1><p>{count(discs, 'disc')}, since {new Date(user.since).toLocaleDateString('en', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</p></div>
        <Link className="cta" to="/replay">Replay</Link>
      </header>
      <Looks />
      <div className="settings">
        <div className="rows">
          <KeepAll />
          {isApp && <AppSwitches />}
          <Switch on={sounds} change={(sounds) => prefer({ sounds })} note="As you move the shelf or change a disc">Sound effects</Switch>
          <Switch on={even} change={(even) => prefer({ even })} note="About as loud from one record to the next">Even loudness</Switch>
          <Switch on={history} change={async (history) => { if (!history) await settle(); await prefer({ history }); }} note={scrobbles ? 'For Replay, your mixes and scrobbling' : 'For Replay and your mixes'}>Remember what I play</Switch>
          <Switch on={skipAi} change={async (skipAi) => { await prefer({ skipAi }); await fresh(); }} note={<>As listed by <a href="https://souloverai.com" target="_blank" rel="noreferrer">Soul Over AI</a></>}>Don’t suggest artists made by AI</Switch>
          {user.owner && info && <Switch on={info.signups} change={async (yes) => { await letOthersIn(yes); await router.invalidate({ sync: true }); }}>Others can create an account</Switch>}
        </div>
        <Rows>
          <Row title="Name" now={user.name}>{(close) => (
            <Form action="Save" done="Your name is saved" close={close} job={async (f) => { await rename(String(f.get('name')).trim()); await router.invalidate({ sync: true }); }}>
              <label><input name="name" aria-label="Your name" autoComplete="name" defaultValue={user.name} required maxLength={80} /></label>
            </Form>
          )}</Row>
          <Row title="Password">{(close) => (
            <Form action="Change password" done="Your password is changed. Other devices are signed out." close={close} job={(f) => changePassword(String(f.get('now')), String(f.get('new')))}>
              <input type="hidden" name="username" autoComplete="username" value={user.email} readOnly />
              <label>Current password<input name="now" type="password" autoComplete="current-password" required maxLength={128} /></label>
              <label>New password<input name="new" type="password" autoComplete="new-password" required minLength={8} maxLength={128} /><small>At least 8 characters</small></label>
            </Form>
          )}</Row>
          <Space />
          {isApp && <Server />}
          {isApp && <Version />}
          {scrobbling && <Scrobblers of={scrobbling} history={history} />}
          <Row title="Clear history">{(close) => (
            <>
              <p>Everything you listened to is forgotten, on all your devices. This can’t be undone.{scrobbles && ' What was scrobbled elsewhere stays there.'}</p>
              <div className="buttons"><Job className="cta" job={async () => { await clearHistory(); await fresh(); say('Your history is cleared'); close(); }}>Clear it</Job><button className="cta quiet" type="button" onClick={close}>Keep it</button></div>
            </>
          )}</Row>
          <Row title="Delete account">{(close) => (
            <Form action="Delete account and collection" done="Your account is deleted" close={close} job={async (f) => { await deleteAccount(String(f.get('now'))); forgetWaiting(); await leave(); }}>
              <p>Your account and your collection are gone for good.</p>
              <label>Password<input name="now" type="password" autoComplete="current-password" required maxLength={128} /></label>
            </Form>
          )}</Row>
          {here
            ? <Row title="Sign out" now={user.email}>{(close) => <div className="buttons"><Job className="cta" job={goodbye}>Sign out and remove {count(here, 'disc')}</Job><button className="cta quiet" type="button" onClick={close}>Stay</button></div>}</Row>
            : <Job className="row" job={goodbye}>Sign out <span>{user.email}</span></Job>}
        </Rows>
      </div>
      {isApp && <p className="made"><Link to="/notices">Made with other people’s work</Link></p>}
    </>
  );
}

// Where the collection lives. A page in the browser belongs to its server, and only the app can go to another one.
function Server() {
  const info = useServerInfo(), here = server.place === HERE;
  return (
    <Row title="Server" now={here ? 'This computer' : info?.name}>{() => (
      <>
        <p>{here ? 'It is there while the app is open.' : new URL(server.address || location.origin).host}</p>
        <div className="buttons">
          {here && <Job className="cta" job={openFolder}>Open the music folder</Job>}
          <button className="cta quiet" type="button" onClick={() => { forgetServer(); location.assign('/'); }}>Use another server</button>
        </div>
      </>
    )}</Row>
  );
}
