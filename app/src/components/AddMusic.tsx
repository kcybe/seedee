import { useRouter } from '@tanstack/react-router';
import { useRef, useState } from 'react';
import { sendSong } from '~/lib/api';
import type { Refused } from '~/lib/server';
import type { Disc } from '~/lib/types';
import { say, useCollection, useUser } from '~/lib/use';
import { count } from './discs';

const KINDS = '.mp3,.m4a,.mp4,.aac,.flac,.wav,.ogg,.oga,.opus,.webm';

// For the owner of the server: their own files go to its music folder, and the discs they are to the shelf.
export function AddMusic() {
  const user = useUser(), collection = useCollection(), router = useRouter(), input = useRef<HTMLInputElement>(null), [left, setLeft] = useState(0);
  if (!user?.owner) return null;
  async function add(files: File[]) {
    const discs = new Map<string, Disc>(), refused: string[] = [], todo = [...files];
    const leaveOut = (e: Refused) => { if (e.status === 401) throw e; refused.push(e.message); }; // once they are signed out the rest is no business of whoever comes next
    setLeft(files.length);
    await Promise.all([1, 2].map(async () => {
      for (let f = todo.shift(); f; f = todo.shift()) {
        try { const d = await sendSong(f); discs.set(d.id!, d); } catch (e) { leaveOut(e as Refused); }
        setLeft((n) => n - 1);
      }
    }));
    const on: Disc[] = [];
    for (const d of discs.values()) try { on.push(await collection.add(d)); } catch (e) { leaveOut(e as Refused); }
    await router.invalidate(); // a disc that was there may have got more songs
    const good = on.length === 1 ? `${on[0]!.title} is on your shelf` : on.length ? `${count(on.length, 'disc')} on your shelf` : '';
    say([good, refused.length > 1 ? `${count(refused.length, 'file')} left out: ${refused[0]}` : refused[0]].filter(Boolean).join('. '));
  }
  return (
    <>
      <input ref={input} type="file" multiple accept={KINDS} hidden aria-label="Music files" onChange={(e) => { const files = [...e.target.files ?? []]; e.target.value = ''; if (files.length) add(files).catch((e: Error) => say(e.message)).finally(() => setLeft(0)); }} />
      <button className="cta quiet" type="button" aria-busy={left > 0 || undefined} disabled={left > 0} onClick={() => input.current!.click()}>{left ? `${count(left, 'song')} to go` : 'Add your music'}</button>
    </>
  );
}
