export async function updateProfileScopedState<T>(
  profileId: string,
  isCurrent: (profileId: string) => boolean,
  save: () => Promise<void>,
  load: (profileId: string) => Promise<T>,
  apply: (value: T) => void
): Promise<void> {
  await save();
  if (!isCurrent(profileId)) return;

  const value = await load(profileId);
  if (!isCurrent(profileId)) return;

  apply(value);
}
