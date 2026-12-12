const assetRoot = '/assets/registration'

export const registrationCharacters = {
  male: { label: 'ผู้ชาย', image: `${assetRoot}/boy.svg` },
  female: { label: 'ผู้หญิง', image: `${assetRoot}/girl.svg` },
} as const

export const defaultRegistrationAvatar = {
  base: 'male',
  starterTop: 'ocean-tshirt',
  starterBottom: 'sport-shorts',
} as const

export type RegistrationBase = keyof typeof registrationCharacters
export type RegistrationSlot = 'bottom' | 'top' | 'shoes'
export type RegistrationSelections = Partial<Record<RegistrationSlot, string | null>>

const items = [
  { id: 'ocean-tshirt', base: 'male', slot: 'top' },
  { id: 'striped-shirt', base: 'male', slot: 'top' },
  { id: 'sport-shorts', base: 'male', slot: 'bottom' },
  { id: 'cat-sweater', base: 'female', slot: 'top' },
  { id: 'mary-jane-shoes', base: 'female', slot: 'shoes' },
] as const

export function isRegistrationBase(value: unknown): value is RegistrationBase {
  return value === 'male' || value === 'female'
}

export function registrationLayers(base: RegistrationBase, selections: RegistrationSelections = {}) {
  const layers: string[] = [registrationCharacters[base].image]
  for (const slot of ['bottom', 'top', 'shoes'] as const) {
    const item = items.find(option => option.base === base && option.slot === slot && option.id === selections[slot])
    if (item) layers.push(`${assetRoot}/${item.id}.svg`)
  }
  return layers
}
