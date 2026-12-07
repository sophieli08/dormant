// try / catch / finally written as a call. The React Compiler (app.json: reactCompiler) can't
// compile a component that has a `finally`, or a `?.`, `??`, `&&` or `? :` inside a `try`, and then
// leaves the whole component unoptimized (it draws again more often). So components write
//   await attempt(async () => { … }, (e) => { … }, () => setBusy(false));
// instead of try { … } catch (e) { … } finally { setBusy(false); }.
// No onError: an error goes on up, as with try/finally. What work (or onError) returns comes back.
export async function attempt<T, U = never>(
  work: () => Promise<T>,
  onError?: (error: unknown) => U | Promise<U>,
  after?: () => void,
): Promise<T | U> {
  try {
    return await work();
  } catch (error) {
    if (!onError) throw error;
    return await onError(error);
  } finally {
    after?.();
  }
}

export function attemptSync<T, U = never>(work: () => T, onError?: (error: unknown) => U, after?: () => void): T | U {
  try {
    return work();
  } catch (error) {
    if (!onError) throw error;
    return onError(error);
  } finally {
    after?.();
  }
}
