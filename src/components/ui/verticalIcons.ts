import type { IconName } from './Icon';

/**
 * «مبروك» and «الأفضل» in the shop's own world (seen-own-icons-task.md: one function chooses, not a condition
 * in every file). A men's tailor gets the thobe and the bisht; a women's workshop or a specialty atelier the
 * dress and the abaya -- never a thobe or a bisht; a fabric store its bolt; a ready-made shop its hanger;
 * a furniture workshop its sofa. An activity not known here gets the men's, the first one Seen had.
 */
export type VerticalIconKind = 'celebrate' | 'best';

const BY_VERTICAL: Record<string, Record<VerticalIconKind, IconName>> = {
  mens_tailoring: { celebrate: 'seen-thobe', best: 'seen-bisht' },
  womens_tailoring: { celebrate: 'seen-dress', best: 'seen-abaya' },
  specialty_clothing: { celebrate: 'seen-dress', best: 'seen-abaya' },
  fabric_store: { celebrate: 'seen-fabric-bolt', best: 'seen-fabric-bolt' },
  ready_made: { celebrate: 'hanger', best: 'hanger' },
  furniture: { celebrate: 'seen-sofa', best: 'seen-sofa' },
};

export function verticalIcon(kind: VerticalIconKind, vertical: string | null | undefined): IconName {
  return (BY_VERTICAL[vertical ?? ''] ?? BY_VERTICAL.mens_tailoring)[kind];
}
