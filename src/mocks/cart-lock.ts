export function withCartLock<T>(action: () => T) {
  return navigator.locks ? navigator.locks.request('kurio-cart', action) : action()
}
