/**
 * C10. A stack of open panels that Escape can close. Only the newest one is
 * dismissed: a settings sheet opened over the profile sheet must not close
 * both. Panels opt in while they are open; keep-alive screens that render a
 * closed modal do not register.
 */
interface Dismisser {
  id: string;
  close: () => void;
}

let stack: Dismisser[] = [];

export function registerEscapeDismiss(id: string, close: () => void): () => void {
  stack.push({ id, close });
  return () => {
    stack = stack.filter((entry) => entry.id !== id);
  };
}

export function hasOpenDismissible(): boolean {
  return stack.length > 0;
}

export function dismissTopEscape(): boolean {
  const top = stack[stack.length - 1];
  if (!top) return false;
  top.close();
  return true;
}
