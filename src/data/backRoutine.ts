export interface BackRoutineExercise {
  id: string;
  name: string;
  equipment: string;
  holds: number;
  holdSeconds: number;
  restSeconds: number;
  hasSides: boolean;
  position: string;
  breathing: string;
}

export const BACK_ROUTINE: BackRoutineExercise[] = [
  {
    id: 'back_pelvic_tilt',
    name: 'Ležeći nagib zdjelice',
    equipment: 'Bez utega',
    holds: 5,
    holdSeconds: 8,
    restSeconds: 5,
    hasSides: false,
    position: 'Na leđima, koljena savijena. Nježno podvuci zdjelicu uz podlogu.',
    breathing: 'Miran izdah uz 20–30 % napora, vrat potpuno opušten.',
  },
  {
    id: 'back_palm_knee_press',
    name: 'Pritisak dlan-o-koljeno',
    equipment: 'Bez utega',
    holds: 4,
    holdSeconds: 10,
    restSeconds: 5,
    hasSides: true,
    position: 'Stopala na podu. Suprotni dlan lagano pritišće koljeno bez pomaka.',
    breathing: 'Lagani izdah, bez zadržavanja daha i napinjanja trbuha.',
  },
  {
    id: 'back_bird_dog',
    name: 'Bird-Dog',
    equipment: 'Bez utega',
    holds: 5,
    holdSeconds: 8,
    restSeconds: 5,
    hasSides: true,
    position: 'Na sve četiri, ispruži suprotnu ruku i nogu do ravne linije.',
    breathing: 'Kontinuirano mirno disanje, donja leđa ravna bez uvijanja.',
  },
  {
    id: 'back_glute_bridge_squeeze',
    name: 'Izometrijski most + jastuk',
    equipment: 'Jastuk / ručnik',
    holds: 3,
    holdSeconds: 15,
    restSeconds: 8,
    hasSides: false,
    position: 'Kukovi do ravne linije koljeno–rame uz blagi stisak jastuka.',
    breathing: 'Miran dah gore, bez izvijanja križa iznad ravne linije.',
  },
  {
    id: 'back_wall_knee_press',
    name: 'Zidni potisak koljenom',
    equipment: 'Zid + ručnik',
    holds: 3,
    holdSeconds: 12,
    restSeconds: 6,
    hasSides: true,
    position: 'Bočno uz zid, podigni bliže koljeno i lagano pritisni u zid.',
    breathing: 'Trup potpuno uspravan, mirno disanje; radi stajna noga.',
  },
  {
    id: 'back_side_plank_or_suitcase',
    name: 'Povišeni bočni izdržaj',
    equipment: 'Zid / stol ili bučica 4–6 kg',
    holds: 3,
    holdSeconds: 15,
    restSeconds: 8,
    hasSides: true,
    position: 'Podlaktica na zidu/stolu u ravnoj liniji (ili Suitcase Hold s bučicom).',
    breathing: 'Tiho, ravnomjerno disanje bez propadanja kukova.',
  },
  {
    id: 'back_wall_sit',
    name: 'Plitko sjedenje uza zid',
    equipment: 'Zid',
    holds: 2,
    holdSeconds: 20,
    restSeconds: 10,
    hasSides: false,
    position: 'Leđa prislonjena uza zid, spusti se u plitki kut od 45–60°.',
    breathing: 'Ravnomjeran dah i opuštena ramena, križa mirno uz zid.',
  },
];
