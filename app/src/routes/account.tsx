// Where the settings were, for whoever kept the address.
import { createFileRoute, redirect } from '@tanstack/react-router';

export const Route = createFileRoute('/account')({ beforeLoad: () => { throw redirect({ to: '/settings', replace: true }); } });
