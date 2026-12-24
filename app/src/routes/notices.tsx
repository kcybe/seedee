// What the app is made of that isn’t Seedee’s own. The list is written while a package is built (scripts/notices.mjs).
import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/notices')({
  // where there is no such file, the answer is the app’s own page
  loader: () => fetch('/notices.txt').then((r) => r.text()).then((t) => (t.startsWith('Seedee is under') ? t : ''), () => ''),
  component: NoticesPage,
});

function NoticesPage() {
  const text = Route.useLoaderData();
  return (
    <>
      <title>Other people’s work · Seedee</title>
      <div className="head"><h1>Other people’s work</h1></div>
      {text ? <pre className="notices">{text}</pre> : <p>The list is written when a package is built, and this isn’t one.</p>}
    </>
  );
}
