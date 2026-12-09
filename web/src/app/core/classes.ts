/**
 * R4b (D13): the approved class map (SHA-256 b7443b82…887b). A Wrong-class review names one of these; the server is
 * authoritative and refuses the AI's own class. shortcut: fixed list; read the job model's map when Exp09 is approved.
 */
export const APPROVED_CLASSES: readonly { id: number; name: string }[] = [
  { id: 0, name: 'Artificial Container' }, { id: 1, name: 'Breeding Place' }, { id: 2, name: 'Drain-Inlet' }, { id: 3, name: 'Tire' },
];

/** Choices for correcting an AI box: every approved class except the one the AI already gave. */
export const classChoices = (aiClassName: string) => APPROVED_CLASSES.filter(c => c.name.toLowerCase() !== aiClassName.trim().toLowerCase());
