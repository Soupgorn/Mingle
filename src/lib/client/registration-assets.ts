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
const layerOrder = ['bottom', 'top', 'shoes'] as const
export type RegistrationSlot = typeof layerOrder[number]
export type RegistrationSelections = Partial<Record<RegistrationSlot, string | null>>

export function isRegistrationBase(value: unknown): value is RegistrationBase {
  return value === 'male' || value === 'female'
}

type RegistrationItem = {
  id: string
  base: RegistrationBase
  slot: RegistrationSlot
  label: string
  image: string
  thumbnail: string
}

export const registrationItems: readonly RegistrationItem[] = ([
  { id: 'ocean-tshirt', base: 'male', slot: 'top', label: 'เสื้อยืดลายทะเล' },
  { id: 'striped-shirt', base: 'male', slot: 'top', label: 'เสื้อเชิ้ตลายทาง' },
  { id: 'sport-shorts', base: 'male', slot: 'bottom', label: 'กางเกงกีฬาขาสั้น' },
  { id: 'cat-sweater', base: 'female', slot: 'top', label: 'เสื้อแขนยาวลายแมว' },
  { id: 'mary-jane-shoes', base: 'female', slot: 'shoes', label: 'รองเท้าคาดสาย' },
] as const).map(item => ({
  ...item,
  image: `${assetRoot}/${item.id}.svg`,
  thumbnail: `${assetRoot}/${item.id}-thumbnail.webp`,
}))

// Each base image includes a complete outfit. Starter selections are overlays.
export const registrationDefaults: Record<RegistrationBase, RegistrationSelections> = {
  male: {},
  female: {},
}

export function registrationLayers(base: RegistrationBase, selections: RegistrationSelections = {}): string[] {
  const layers: string[] = [registrationCharacters[base].image]
  for (const slot of layerOrder) {
    const item = registrationItems.find(option =>
      option.base === base && option.slot === slot && option.id === selections[slot],
    )
    if (item) layers.push(item.image)
  }
  return layers
}
