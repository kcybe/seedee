// An error whose message is meant for the person using the app.
export interface Told extends Error { status: number; retry?: number }
export const fail = (status: number, message: string) => Object.assign(new Error(message), { status }) as Told
