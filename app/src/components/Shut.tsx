import { Cross } from './icons';

/** Shuts what only shows something, at its top right. Where something is asked there is a word for it instead. */
export const Shut = ({ id, shut }: { id?: string; shut(): void }) => <button type="button" className="shut" id={id} aria-label="Close" title="Close" onClick={shut}><Cross /></button>;
