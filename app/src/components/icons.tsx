import { LETTERS, SIZE } from '~/lib/wordmark';

const Icon = ({ d, name }: { d: string; name?: string }) => <svg className={name} viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
export const Plus = () => <Icon name="plus" d="M12 5.5v13M5.5 12h13" />;
export const Minus = () => <Icon name="minus" d="M5.5 12h13" />;
export const Check = () => <Icon name="check" d="M6 12.6l4 4 8-9" />;
export const Play = () => <Icon name="solid" d="M8.5 5.8v12.4L18.6 12z" />;
export const Here = () => <svg className="here" viewBox="0 0 24 24" aria-hidden="true"><path fillRule="evenodd" d="M12 2a10 10 0 100 20 10 10 0 000-20zm1.2 5v6.1l2.3-2.3 1.7 1.7-5.2 5.2-5.2-5.2 1.7-1.7 2.3 2.3V7z" /></svg>;
export const Left = () => <Icon d="M15 5l-7 7 7 7" />;
export const Right = () => <Icon d="M9 5l7 7-7 7" />;
export const Glass = () => <Icon d="M16.7 10.5a6.2 6.2 0 11-12.4 0 6.2 6.2 0 0112.4 0zM15.2 15.2L20 20" />;
export const Cube = () => <Icon d="M12 3l8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9" />;
export const Up = () => <Icon d="M5 15l7-7 7 7" />;
export const Down = () => <Icon d="M5 9l7 7 7-7" />;
export const Radio = () => <Icon d="M12 12h.01M8.8 15.2a4.5 4.5 0 010-6.4M15.2 8.8a4.5 4.5 0 010 6.4M5.6 18.4a9 9 0 010-12.8M18.4 5.6a9 9 0 010 12.8" />;
export const ToDisc = () => <Icon d="M12 3.5a8.5 8.5 0 108.5 8.5M12 10.5a1.5 1.5 0 100 3 1.5 1.5 0 000-3M18.5 3v6M15.5 6h6" />;
export const Queue = () => <Icon d="M4 6h16M4 11h8M4 16h8M15.5 11.5v8l5.5-4z" />;
export const Grip = () => <Icon name="grip" d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" />;
export const Cross = () => <Icon d="M7 7l10 10M17 7L7 17" />;
export const Shuffle = () => <Icon d="M3.5 7h3c5 0 6 10 11 10h3M3.5 17h3c5 0 6-10 11-10h3M17.5 4l3 3-3 3M17.5 14l3 3-3 3" />;
export const Repeat = ({ one }: { one?: boolean }) => <Icon d={`M4 12v-1.5a4 4 0 014-4h11M16 3.5l3 3-3 3M20 12v1.5a4 4 0 01-4 4H5M8 14.5l-3 3 3 3${one ? 'M11 10.8l1.6-1.3v5' : ''}`} />;
export const Mic = () => <Icon d="M12 14.5a3 3 0 003-3V7a3 3 0 00-6 0v4.5a3 3 0 003 3zM6 11.5a6 6 0 0012 0M12 17.5V21" />;
export const Heart = () => <Icon d="M12 20.2C7.2 16.6 3.2 13.2 3.2 9.1 3.2 6.4 5.3 4.4 7.8 4.4c1.7 0 3.3.9 4.2 2.5.9-1.6 2.5-2.5 4.2-2.5 2.5 0 4.6 2 4.6 4.7 0 4.1-4 7.5-8.8 11.1z" />;
export const Camera = () => <Icon d="M4 8.5a2 2 0 012-2h1.8l1.5-2h5.4l1.5 2H18a2 2 0 012 2V17a2 2 0 01-2 2H6a2 2 0 01-2-2zM12 15.8a3.2 3.2 0 100-6.4 3.2 3.2 0 000 6.4z" />;
export const Lock = () => <Icon d="M7 11h10a1.5 1.5 0 011.5 1.5v6A1.5 1.5 0 0117 20H7a1.5 1.5 0 01-1.5-1.5v-6A1.5 1.5 0 017 11zM8.5 11V8a3.5 3.5 0 017 0v3" />;
export const Eye = () => <Icon d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 15a3 3 0 100-6 3 3 0 000 6z" />;
export const Head = () => <Icon d="M12 12.2a4 4 0 100-8 4 4 0 000 8zM4.6 20c.7-3.6 3.7-5.3 7.4-5.3s6.7 1.7 7.4 5.3" />;
/** The app's name, drawn, in the colour of the text around it; .mark in styles.css says how wide. */
export const Wordmark = () => <><svg viewBox={Object.values(SIZE).join(' ')} aria-hidden="true"><path fillRule="evenodd" d={LETTERS} /></svg><span className="sr">Seedee</span></>;
