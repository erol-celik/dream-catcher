/**
 * Goes back in history, or to `fallback` when the page was opened directly
 * (e.g. after a refresh) and there is nothing to go back to inside the app.
 */
export function goBack(navigate, fallback = '/') {
  if (window.history.state?.idx > 0) {
    navigate(-1);
  } else {
    navigate(fallback, { replace: true });
  }
}
