const LIFT_TYPES: Record<string, string> = {
  cable_car: 'Cable car',
  gondola: 'Gondola',
  chair_lift: 'Chair lift',
  mixed_lift: 'Mixed lift',
  drag_lift: 'Drag lift',
  't-bar': 'T-bar',
  'j-bar': 'J-bar',
  platter: 'Platter',
  rope_tow: 'Rope tow',
  magic_carpet: 'Magic carpet',
  funicular: 'Funicular',
  railway: 'Railway',
};

export function liftLabel(type: string): string {
  return LIFT_TYPES[type] ?? type.replaceAll('_', ' ');
}
