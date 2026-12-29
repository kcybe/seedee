import { Link, createFileRoute, redirect, useRouter } from '@tanstack/react-router';
import { AppSwitches, LookForNew } from '~/components/Desktop';
import { KeepAll, Space } from '~/components/Device';
import { Equalizer } from '~/components/Equalizer';
import { Job, count } from '~/components/discs';
import { Right } from '~/components/icons';
import { LettersSwitch } from '~/components/Keys';
import { Looks } from '~/components/Looks';
import { useGoodbye } from '~/components/Me';
import { Scrobblers } from '~/components/Scrobbling';
import { Form, Part, Row, Rows, Switch, useOpen } from '~/components/settings';
import { Version } from '~/components/Update';
import { changePassword, deleteAccount, getScrobbling, letOthersIn, rename } from '~/lib/api';
import { openFolder } from '~/lib/here';
import { canKeep, discsForSure, useDiscsHere } from '~/lib/keeping';
import { clearHistory, forgetWaiting, settle } from '~/lib/listening';
import { prefer, usePreferences } from '~/lib/preferences';
import { HERE, forgetServer, isApp, link, server } from '~/lib/server';
import { say, useServerInfo, useUser } from '~/lib/use';
import { NAMELESS } from '../../../server/app/services/ids.js';

export const Route = createFileRoute('/settings')({
  loader: async ({ parentMatchPromise }) => {
    if (!(await parentMatchPromise).loaderData?.user) throw redirect({ to: '/sign-in', search: { next: '/settings' } });
    return link.now.up ? getScrobbling().catch(() => null) : null; // without an answer those rows aren't shown
  },
  staleTime: 0, // whether plays get through can have changed since last time
  component: SettingsPage,
});

// What belongs together stands together, who somebody is first and what Seedee is last. What can't be taken back is last in its part.
function SettingsPage() {
  const user = useUser(), info = useServerInfo(), { sounds, even, history, skipAi } = usePreferences(), router = useRouter(), { leave } = useGoodbye(), scrobbling = Route.useLoaderData();
  const scrobbles = !!(scrobbling?.listenbrainz || scrobbling?.lastfm);
  if (!user) return null; // on the way out
  const fresh = () => router.invalidate({ filter: (r) => r.routeId === '/store' }); // its mixes were made with what it was before
  return (
    <>
      <title>Settings · Seedee</title>
      <div className="head"><h1>Settings</h1></div>
      <Rows>
        <Part title="Account">
          {user.handle && <Link className="row" to="/people/$handle" params={{ handle: user.handle }}>Profile <span>{!NAMELESS.test(user.handle) && `@${user.handle}`}</span><Right /></Link> /* a server that is older than this app has none */}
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
          <SignOut email={user.email} />
          <Row title="Delete account">{(close) => (
            <Form action="Delete account and collection" done="Your account is deleted" close={close} job={async (f) => { await deleteAccount(String(f.get('now'))); forgetWaiting(); await leave(); }}>
              <p>Your account and your collection are gone for good.</p>
              <label>Password<input name="now" type="password" autoComplete="current-password" required maxLength={128} /></label>
            </Form>
          )}</Row>
        </Part>
        <Looks />
        <Part title="Sound">
          <Switch on={even} change={(even) => prefer({ even })} note="About as loud from one record to the next">Even loudness</Switch>
          <Equalizer />
          <Switch on={sounds} change={(sounds) => prefer({ sounds })} note="As you move the shelf or change a disc">Sound effects</Switch>
        </Part>
        <Part title="Listening">
          <Switch on={history} change={async (history) => { if (!history) await settle(); await prefer({ history }); }} note={<>For <Link to="/replay">Replay</Link>{scrobbles ? ', your mixes and scrobbling' : ' and your mixes'}</>}>Remember what I play</Switch>
          <Switch on={skipAi} change={async (skipAi) => { await prefer({ skipAi }); await fresh(); }} note={<>As listed by <a href="https://souloverai.com" target="_blank" rel="noreferrer">Soul Over AI</a></>}>Don’t suggest artists made by AI</Switch>
          {scrobbling && <Scrobblers of={scrobbling} history={history} />}
          <Row title="Clear history">{(close) => (
            <>
              <p>Everything you listened to is forgotten, on all your devices. This can’t be undone.{scrobbles && ' What was scrobbled elsewhere stays there.'}</p>
              <div className="buttons"><Job className="cta" job={async () => { await clearHistory(); await fresh(); say('Your history is cleared'); close(); }}>Clear it</Job><button className="cta quiet" type="button" onClick={close}>Keep it</button></div>
            </>
          )}</Row>
        </Part>
        <Part title="This device">{(isApp || canKeep()) && <><KeepAll /><Space /></>}<LettersSwitch />{isApp && <AppSwitches />}</Part>
        {(isApp || user.owner && info) && (
          <Part title="Server">
            {isApp && <Server />}
            {user.owner && info && <Switch on={info.signups} change={async (yes) => { await letOthersIn(yes); await router.invalidate({ sync: true }); }}>Others can create an account</Switch>}
          </Part>
        )}
        {isApp && <Part title="About"><Version /><LookForNew /><Link className="row" to="/notices">Made with other people’s work <span /><Right /></Link></Part>}
      </Rows>
    </>
  );
}

// Right after the app was opened it may not be known yet what is on this device, and nobody loses that without being asked.
function SignOut({ email }: { email: string }) {
  const here = useDiscsHere(), { goodbye } = useGoodbye(), open = useOpen();
  if (!here) return <Job className="row" job={async () => { if (await discsForSure()) open('Sign out'); else await goodbye(); }}>Sign out <span>{email}</span></Job>;
  return <Row title="Sign out" now={email}>{(close) => <div className="buttons"><Job className="cta" job={goodbye}>Sign out and remove {count(here, 'disc')}</Job><button className="cta quiet" type="button" onClick={close}>Stay</button></div>}</Row>;
}

// Where the collection lives. A page in the browser belongs to its server, and only the app can go to another one.
function Server() {
  const info = useServerInfo(), here = server.place === HERE;
  return (
    <Row title="Connected to" now={here ? 'This computer' : info?.name}>{() => (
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
