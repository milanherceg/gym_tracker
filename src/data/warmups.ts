export interface WarmupItem {
  id: string;
  name: string;
  equipmentTag: string;
  target: string;
  cue: string;
}

const PUSH_WARMUP: WarmupItem[] = [
  {
    id: 'wu_push_cat_cow',
    name: 'Mačka–krava (blago)',
    equipmentTag: 'Podloga',
    target: '8 sporih pon.',
    cue: 'Nježno razgibaj gornji dio leđa uz mirno disanje.',
  },
  {
    id: 'wu_push_external_rotation',
    name: 'Vanjska rotacija ramena',
    equipmentTag: 'Traka • Ljestve (lakat)',
    target: '12 pon. / ruka',
    cue: 'Lakat uz rebra, polako rotiraj podlakticu prema van.',
  },
  {
    id: 'wu_push_face_pull',
    name: 'Lagani Face Pull',
    equipmentTag: 'Traka • Ljestve (oči)',
    target: '12–15 pon.',
    cue: 'Povlači krajeve trake prema čelu i spoji lopatice.',
  },
  {
    id: 'wu_push_standing_press',
    name: 'Stojeći potisak naprijed',
    equipmentTag: 'Traka • Ljestve (prsa)',
    target: '12 pon.',
    cue: 'Leđima uz ljestve, kontrolirani potisak ravno naprijed.',
  },
];

const PULL_WARMUP: WarmupItem[] = [
  {
    id: 'wu_pull_open_book',
    name: 'Otvorena knjiga',
    equipmentTag: 'Podloga',
    target: '6 pon. / strana',
    cue: 'Na boku, polako otvaraj gornju ruku na izdah; kukovi mirni.',
  },
  {
    id: 'wu_pull_straight_arm',
    name: 'Povlačenje ravnim rukama',
    equipmentTag: 'Traka • Ljestve (visoko)',
    target: '12 pon.',
    cue: 'Trup uspravan, povuci ravne ruke do bedara na izdah.',
  },
  {
    id: 'wu_pull_scapular_row',
    name: 'Skapularno veslanje',
    equipmentTag: 'Traka • Ljestve (prsa)',
    target: '12–15 pon.',
    cue: 'Spoji lopatice pa povuci laktove uz tijelo bez ljuljanja.',
  },
  {
    id: 'wu_pull_biceps_curl',
    name: 'Lagani biceps pregib',
    equipmentTag: 'Traka • Ljestve (nisko)',
    target: '12 pon.',
    cue: 'Laktovi mirno uz tijelo, zagrij tetive bez trzanja.',
  },
];

const LEGS_WARMUP: WarmupItem[] = [
  {
    id: 'wu_legs_pelvic_bridge',
    name: 'Nagib zdjelice + lagani most',
    equipmentTag: 'Podloga',
    target: '8 pon.',
    cue: 'Blago podvuci zdjelicu i podigni kukove do ravne linije.',
  },
  {
    id: 'wu_legs_tke',
    name: 'Terminalna ekstenzija koljena (TKE)',
    equipmentTag: 'Traka • Ljestve (koljeno)',
    target: '12–15 pon. / noga',
    cue: 'Traka iza koljena, polako opruži koljeno stiskom kvadricepsa.',
  },
  {
    id: 'wu_legs_hip_abduction',
    name: 'Stojeća abdukcija kuka',
    equipmentTag: 'Traka • Ljestve (nisko)',
    target: '10–12 pon. / noga',
    cue: 'Drži se za ljestve, odmiči vanjsku nogu bez naginjanja trupa.',
  },
  {
    id: 'wu_legs_pallof',
    name: 'Lagani Pallof Press',
    equipmentTag: 'Traka • Ljestve (prsa)',
    target: '8–10 pon. / strana',
    cue: 'Izdah pri guranju ruku naprijed, trup potpuno miran.',
  },
];

export const WARMUPS_BY_TEMPLATE: Record<string, WarmupItem[]> = {
  tpl_push: PUSH_WARMUP,
  tpl_pull: PULL_WARMUP,
  tpl_legs_a: LEGS_WARMUP,
  tpl_legs_b: LEGS_WARMUP,
};

export function getWarmupForTemplate(
  templateId: string,
  templateName?: string
): WarmupItem[] {
  if (WARMUPS_BY_TEMPLATE[templateId]) {
    return WARMUPS_BY_TEMPLATE[templateId];
  }
  const lower = (templateName ?? '').toLowerCase();
  if (lower.includes('pull') || lower.includes('leđ')) {
    return PULL_WARMUP;
  }
  if (lower.includes('leg') || lower.includes('nog')) {
    return LEGS_WARMUP;
  }
  return PUSH_WARMUP;
}
