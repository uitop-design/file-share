import { Drive } from './pages/Drive';
import { PublicSharePage } from './pages/PublicSharePage';

/** Two screens only, so a path check is enough: `/s/<token>` is the public share page. */
export function App() {
  const match = /^\/s\/([\w-]+)\/?$/.exec(window.location.pathname);
  return match?.[1] ? <PublicSharePage token={match[1]} /> : <Drive />;
}
