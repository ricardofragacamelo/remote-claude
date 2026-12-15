/** What the names are translated with: a key, and the words when it has none. */
type Words = (key: string, options: { readonly defaultValue: string }) => string;

/** The longest name a new step is born with — the format takes up to 64 (plan 40, D-14). */
export const STEP_NAME_LENGTH = 32;

/** The name of an action as one segment of a key: `session.start` → `sessionStart`. */
function actionKey(action: string): string {
  const [first = '', ...rest] = action.split('.');
  return first + rest.map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join('');
}

/**
 * [words] as a name a step can take: ASCII without accents, lower case, words joined by `-`, starting
 * with a letter, cut at a word's end within {@link STEP_NAME_LENGTH} (plan 40, D-14; S-95, S-96).
 */
export function slugOf(words: string): string {
  const slug = words
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^[^a-z]+|-+$/g, '');
  if (slug.length <= STEP_NAME_LENGTH) {
    return slug;
  }
  const cut = slug.slice(0, STEP_NAME_LENGTH + 1);
  const end = cut.lastIndexOf('-');
  return (end > 0 ? cut.slice(0, end) : slug.slice(0, STEP_NAME_LENGTH)).replace(/-+$/, '');
}

/**
 * The name a new step of [action] is born with, before the collision's number (plan 40, B-20; D-14):
 * the short verb of the action in the person's language — `avisar`, `decidir`, `verificar` —, or the
 * action itself when the catalogue of words lacks it. The examples of the starter never go in it.
 */
export function stepNameOf(t: Words, action: string): string {
  const key = `workflowEditor.stepName.${actionKey(action)}`;
  const words = t(`workflowEditor.stepName.${actionKey(action)}`, { defaultValue: '' });
  return slugOf(words === '' || words === key ? action : words) || 'step';
}
