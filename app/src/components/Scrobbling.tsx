// The rows on the account page for having what somebody plays sent to ListenBrainz or Last.fm. The server does
// the sending; here they only say who to, and see how it is going.
import { useRouter } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { connectListenbrainz, disconnectScrobbler, finishLastfm, startLastfm } from '~/lib/api';
import type { Scrobbler, Scrobbling } from '~/lib/types';
import { say } from '~/lib/use';
import { Job, count } from './discs';
import { Form, Row } from './settings';

const NAMES = { listenbrainz: 'ListenBrainz', lastfm: 'Last.fm' };
const PROFILES = { listenbrainz: 'https://listenbrainz.org/user/', lastfm: 'https://www.last.fm/user/' };
type Service = keyof typeof NAMES;

/** `history`: whether what somebody plays is remembered at all. Nothing is sent while it isn't. */
export function Scrobblers({ of, history }: { of: Scrobbling; history: boolean }) {
  return (Object.keys(NAMES) as Service[]).map((service) => of[service] !== undefined && <Service key={service} service={service} to={of[service]} history={history} />);
}

function Service({ service, to, history }: { service: Service; to: Scrobbler | null; history: boolean }) {
  const router = useRouter(), name = NAMES[service];
  const again = () => router.invalidate({ filter: (r) => r.routeId === '/account', sync: true });
  const connected = async () => { await again(); say(`Connected to ${name}`); };
  return (
    <Row title={name} now={to ? (to.refused ? 'Stopped' : history ? to.name : 'Paused') : undefined}>{(close) => {
      const disconnect = async () => { await disconnectScrobbler(service); await again(); say(`${name} is disconnected`); close(); };
      const paused = !history && <p>Nothing is scrobbled while <i>Remember what I play</i> is off.</p>;
      if (to && !to.refused) return (
        <>
          <p>What you play is scrobbled to <a href={PROFILES[service] + encodeURIComponent(to.name)} target="_blank" rel="noreferrer">{to.name}</a> on {name}, once you have heard half of a song or four minutes of it.</p>
          {to.waiting > 0 && <p>{count(to.waiting, 'play')} waiting, because {name} can’t be reached.</p>}
          {paused}
          <div className="buttons"><Job className="cta" job={disconnect}>Disconnect</Job><button className="cta quiet" type="button" onClick={close}>Keep it</button></div>
        </>
      );
      const lost = to && <p className="trouble">{name} no longer takes this connection, so nothing is sent.{to.waiting > 0 && ` ${count(to.waiting, 'play')} waiting.`}</p>;
      return (
        <>
          {lost}
          {paused}
          {service === 'lastfm'
            ? <Lastfm close={close} connected={async () => { await connected(); close(); }} />
            : (
              <Form action="Connect" done="Connected to ListenBrainz" close={close} job={async (f) => { await connectListenbrainz(String(f.get('token')).trim()); await again(); }}>
                <p>What you play from now on is scrobbled to ListenBrainz too. Your user token is in <a href="https://listenbrainz.org/settings/" target="_blank" rel="noreferrer">your settings there</a>.</p>
                <label>User token<input name="token" type="password" autoComplete="off" spellCheck={false} required maxLength={128} /></label>
              </Form>
            )}
          {to && <div className="buttons"><Job className="cta quiet" job={disconnect}>Disconnect</Job></div>}
        </>
      );
    }}</Row>
  );
}

// Last.fm is allowed on its own page. Somebody goes there by a link, so that the app and every browser let them,
// and says here when they are back.
function Lastfm({ close, connected }: { close(): void; connected(): Promise<void> }) {
  const [url, setUrl] = useState(''), link = useRef<HTMLAnchorElement>(null);
  useEffect(() => { link.current?.focus(); }, [url]);
  if (!url) return (
    <>
      <p>What you play from now on is scrobbled to Last.fm too. You allow that on their page, and come back.</p>
      <div className="buttons"><Job className="cta" job={async () => setUrl((await startLastfm()).url)}>Connect</Job><button className="cta quiet" type="button" onClick={close}>Not now</button></div>
    </>
  );
  return (
    <>
      <p role="status">Allow Seedee on Last.fm’s page, then come back here.</p>
      <div className="buttons">
        <a className="cta" ref={link} href={url} target="_blank" rel="noreferrer">Open Last.fm</a>
        <Job className="cta quiet" job={() => finishLastfm().then(connected, (e) => { if (e.status === 410) setUrl(''); throw e; })}>I’ve allowed it</Job>
      </div>
    </>
  );
}
