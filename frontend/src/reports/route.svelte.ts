/**
 * Create a reactive props proxy to allow updating of props.
 *
 * Only replacing the props is reactive, the values themselves are not made deeply
 * reactive.
 */
export function updateable_props<T extends Record<string, unknown>>(
  raw_props: T,
): [props: T, update_props: (v: T) => void] {
  let current = $state.raw(raw_props);
  const props = new Proxy<T>({} as T, {
    get: (_target, key) => Reflect.get(current, key),
    has: (_target, key) => Reflect.has(current, key),
    ownKeys: () => Reflect.ownKeys(current),
    getOwnPropertyDescriptor: (_target, key) =>
      Reflect.getOwnPropertyDescriptor(current, key),
  });
  return [
    props,
    (new_props) => {
      current = new_props;
    },
  ];
}
