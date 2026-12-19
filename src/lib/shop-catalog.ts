export type ShopTab = 'head' | 'top' | 'bottom' | 'shoes' | 'scene'

export const shopTabs: readonly { id: ShopTab; label: string }[] = [
  { id: 'head', label: 'หมวก & หัว' },
  { id: 'top', label: 'เสื้อ' },
  { id: 'bottom', label: 'กางเกง' },
  { id: 'shoes', label: 'รองเท้า' },
  { id: 'scene', label: 'ฉากบ้าน' },
]

export type CatalogEntry = {
  id: string
  tab: ShopTab
  name: string
  art: string
  overlay?: string
  description: string
  comingSoon?: boolean
  fallbackPrice?: number
}

const headDescription = 'หมวด หมวก & หัว'
const sceneDescription = 'ฉากบ้าน · ใช้ได้เฉพาะหน้าบ้าน'

export const shopCatalog: readonly CatalogEntry[] = [
  { id: 'hat-beret', tab: 'head', name: 'หมวกเบเรต์', art: '/assets/shop/item-hat-beret.svg', description: headDescription },
  { id: 'scarf-red', tab: 'head', name: 'ผ้าพันคอแดง', art: '/assets/shop/item-scarf-red.svg', description: headDescription },
  { id: 'flower-clip', tab: 'head', name: 'กิ๊บดอกไม้', art: '/assets/shop/item-flower-clip.svg', description: headDescription },
  {
    id: 'hat-beanie',
    tab: 'head',
    name: 'หมวกไหมพรม',
    art: '/assets/shop/item-beanie.svg',
    overlay: '/assets/shop/overlay-beanie.svg',
    description: 'หมวด หมวก & หัว · อุ่น ๆ สำหรับหน้าหนาว',
  },
  { id: 'cat-ears', tab: 'head', name: 'ที่คาดหูแมว', art: '/assets/shop/item-cat-ears.svg', description: headDescription },
  { id: 'round-glasses', tab: 'head', name: 'แว่นกลม', art: '/assets/shop/item-round-glasses.svg', description: headDescription },
  { id: 'scene-living-room', tab: 'scene', name: 'ห้องนั่งเล่นอุ่น ๆ', art: '/assets/shop/thumb-living-room.svg', description: sceneDescription },
  { id: 'scene-cafe', tab: 'scene', name: 'คาเฟ่อบอุ่น', art: '/assets/shop/thumb-cafe.svg', description: sceneDescription },
  {
    id: 'scene-garden',
    tab: 'scene',
    name: 'สวนหลังบ้าน',
    art: '/assets/shop/thumb-garden.svg',
    description: sceneDescription,
    comingSoon: true,
    fallbackPrice: 250,
  },
  {
    id: 'scene-attic',
    tab: 'scene',
    name: 'ห้องใต้หลังคา',
    art: '/assets/shop/thumb-attic.svg',
    description: sceneDescription,
    comingSoon: true,
    fallbackPrice: 250,
  },
  {
    id: 'scene-seaside',
    tab: 'scene',
    name: 'ริมทะเล',
    art: '/assets/shop/thumb-seaside.svg',
    description: sceneDescription,
    comingSoon: true,
    fallbackPrice: 300,
  },
  {
    id: 'scene-library',
    tab: 'scene',
    name: 'ห้องสมุดเงียบ ๆ',
    art: '/assets/shop/thumb-library.svg',
    description: sceneDescription,
    comingSoon: true,
    fallbackPrice: 350,
  },
]

export type ShopItem = {
  id: string
  slot: string
  name: string
  price_coins: number | null
  owned: boolean
  equipped: boolean
}

export type ShopCard = CatalogEntry & { price: number | null; owned: boolean; equipped: boolean }

export type HomeScene = 'living-room' | 'cafe'

export function sceneKey(itemId: string): HomeScene | null {
  if (itemId === 'scene-living-room') return 'living-room'
  if (itemId === 'scene-cafe') return 'cafe'
  return null
}

export function shopCards(tab: ShopTab, items: readonly ShopItem[], appliedScene: HomeScene): ShopCard[] {
  const cards: ShopCard[] = []
  for (const entry of shopCatalog) {
    if (entry.tab !== tab) continue

    if (entry.comingSoon) {
      cards.push({ ...entry, price: entry.fallbackPrice ?? null, owned: false, equipped: false })
      continue
    }

    const server = items.find(candidate => candidate.id === entry.id)
    if (!server) continue

    if (tab === 'scene') {
      cards.push({
        ...entry,
        price: server.price_coins,
        owned: entry.id === 'scene-living-room' || server.owned,
        equipped: sceneKey(entry.id) === appliedScene,
      })
    } else {
      cards.push({ ...entry, price: server.price_coins, owned: server.owned, equipped: server.equipped })
    }
  }
  return cards
}

export function purchaseSummary(price: number, balance: number): { after: number; enough: boolean } {
  const after = balance - price
  return { after, enough: after >= 0 }
}
