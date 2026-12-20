import EmptyState from './EmptyState.jsx';
import ErrorState from './ErrorState.jsx';
import LoadingState from './LoadingState.jsx';

// One place for the three states every data screen needs. `query` is what useApi returns; `isEmpty` says when the
// data counts as empty (an empty list by default); `children` renders the data.
// Data already on screen stays while a retry is out, so the page does not jump.
// `errorNote`: on a screen with several parts and one Retry for all of them (the home page), the part says only this
// line when it failed, and the screen shows the error with its Retry once.
export default function DataState({
  query,
  emptyText,
  isEmpty = (d) => Array.isArray(d) && d.length === 0,
  loadingLabel,
  errorNote,
  children,
}) {
  if (query.status === 'error') {
    if (errorNote) return <p className="state state-error-note">{errorNote}</p>;
    return <ErrorState error={query.error} onRetry={query.retry} />;
  }
  if (query.data === null || query.data === undefined) return <LoadingState label={loadingLabel} />;
  if (isEmpty(query.data)) return <EmptyState>{emptyText}</EmptyState>;
  return children(query.data);
}
