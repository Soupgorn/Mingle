# Shop Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild `/shop` to match Figma frames 04 (browse), 22 (purchase confirm) and 24 (home scenes) of the RE Connect file.

**Architecture:** A new migration seeds the Figma catalog (head items and home scenes). A pure module `src/lib/shop-catalog.ts` maps server items to cards and computes purchase math (unit-tested). The page `src/components/shop/shop.tsx` is rewritten as a 1440 × 900 two-column screen: a try-on stage on the left and the shop panel on the right, plus a confirm modal. Styling lives in a new `src/components/shop/shop.css`.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript, plain CSS (no Tailwind), Supabase Postgres, `node --test` via `tsx`, PGlite data tests.

**Spec:** Figma file `T9HFKqBGna1svLgcDXzZuF` (RE Connect). Frame nodes `288:245` (04), `173:71` (22), `173:601` (24). Reference screenshots are saved in [shop-figma/](shop-figma/): `04-browse.png`, `22-confirm.png`, `24-scenes.png`. All art is already downloaded to `public/assets/shop/`. **You do not need Figma access.** Every value you need is in this plan.

## Global Constraints

- Work on branch `feat/shop-redesign` (already created from `master`; assets already in `public/assets/shop/`, not yet committed).
- Never push. Never touch `.github/workflows/deploy.yml` or `fnox.toml`. A push to `master` deploys to production.
- No Tailwind, no new dependencies. Plain CSS in `src/components/shop/shop.css`, imported from `shop.tsx`.
- Desktop only, 1440 × 900 is the design size. Fonts are already loaded in `globals.css`: `Mali` (body) and `'Chakra Petch'` (titles).
- Colour tokens (declare once on `.shop-screen`): `--shop-cream #fff3e0`, `--shop-soft #fffaf2`, `--shop-brown #4b3427`, `--shop-muted #806b5a`, `--shop-border #ddcdb9`, `--shop-red #e55251`, `--shop-lyel #fff0b5`, `--shop-yellow #ffbf01`.
- Use `<img>` with the asset's own `width`/`height` attributes for every SVG in `public/assets/shop/`. Do not inline or redraw SVGs.
- UI copy is Thai and must match the Figma copy below exactly. Copy marked *(not in Figma)* is our own wording for states Figma does not draw; use it verbatim.
- Run `npm.cmd run typecheck` and `npm.cmd test` before every commit; both must pass.

## Review Focus

1. **Not enough coins.** Balance below price: the modal's "หลังซื้อเหลือ" row must read `เหรียญไม่พอ` and the primary button must become a link `เติมเหรียญ` to `/topup`, never a buy call. Test in Task 2 (`purchaseSummary`).
2. **Double-click on "ซื้อเลย".** A second click while the request is in flight must not send a second buy. Disable both modal buttons while `busy`. Checked in Task 4 verification.
3. **Already-owned items arriving from the server** (`owned: true`) must never show a price or a buy button. Test in Task 2 (`shopCards`).
4. **Items in the DB that are not in the catalog** (old `hat-1`, `outfit-cloud`, `frame-*`, `bubble-*`) must not appear in the grid. Test in Task 2.
5. **Signed-out user / API error.** The page must show the existing Thai error (from `errorMessage`) inside the panel, not crash or show an empty grid. Checked in Task 3 verification.

---

### Task 0: Bring in the test-runner fixes

`master` cannot run `npm test`: server tests need the `tsx` loader and the PGlite data test needs a `cron.schedule` stub. Both are fixed on branch `fix/test-suite` (commit `1717860`).

- [ ] **Step 1:** `git merge --no-edit fix/test-suite` (on `feat/shop-redesign`).
- [ ] **Step 2:** Run `npm.cmd test`. Expected: 2 server tests pass, 8 `PASS` lines from the data test, exit 0.

### Task 1: Seed the Figma catalog

**Files:**
- Create: `supabase/migrations/20261219000100_shop_catalog.sql`
- Modify: `supabase/tests/data.mjs` (append a new block before the final `finally`/close of the `try`)

**Interfaces:**
- Produces: `items` rows (all `active = true`):

| id | slot | name | price_coins | source |
|---|---|---|---|---|
| `hat-beret` | hat | หมวกเบเรต์ | null | free |
| `scarf-red` | hat | ผ้าพันคอแดง | null | free |
| `flower-clip` | hat | กิ๊บดอกไม้ | 80 | coins |
| `hat-beanie` | hat | หมวกไหมพรม | 150 | coins |
| `cat-ears` | hat | ที่คาดหูแมว | 200 | coins |
| `round-glasses` | hat | แว่นกลม | 120 | coins |
| `scene-living-room` | scene | ห้องนั่งเล่นอุ่น ๆ | null | free |
| `scene-cafe` | scene | คาเฟ่อบอุ่น | 300 | coins |

- Produces: `items.slot` check now allows `'scene'`. (`src/components/space/scenes.tsx` already looks for `scene-cafe` with slot `scene`, so My Space starts working with this row.)

- [ ] **Step 1: Write the failing data test.** In `supabase/tests/data.mjs`, after the existing blocks, add a block that runs as superuser (`await db.exec('reset role')` first):
  - `select id, price_coins from items where id in ('hat-beanie','scene-cafe') order by id` → `[{id:'hat-beanie',price_coins:150},{id:'scene-cafe',price_coins:300}]`
  - insert a wallet for user `a` with balance 200 (`insert into wallets(user_id,balance) values ($1,200) on conflict (user_id) do update set balance=200`)
  - `select buy_item($1,'hat-beanie') result` → `result.balance === 50`
  - `buy_item($1,'scene-cafe')` rejects with `/insufficient-coins/`
  - `buy_item($1,'hat-beanie')` again rejects with `/already-owned/`
  - end with `console.log('PASS shop catalog and purchases')`
- [ ] **Step 2:** Run `npm.cmd run test:data`. Expected: fails on the first assertion (rows missing).
- [ ] **Step 3: Write the migration.** Drop and re-add the slot check: `alter table public.items drop constraint items_slot_check, add constraint items_slot_check check (slot in ('hat','outfit','frame','bubble','scene'));` then `insert … on conflict (id) do update set slot=excluded.slot, name=excluded.name, price_coins=excluded.price_coins, source=excluded.source, active=true` with the 8 rows above.
- [ ] **Step 4:** Run `npm.cmd run test:data`. Expected: all previous `PASS` lines plus `PASS shop catalog and purchases`.
- [ ] **Step 5: Commit** migration, data test, and the downloaded art: `git add supabase public/assets/shop docs/superpowers/plans && git commit -m "Seed Figma shop catalog and home scenes"`

### Task 2: Catalog module (pure logic)

**Files:**
- Create: `src/lib/shop-catalog.ts`
- Test: `tests/server/shop.test.mjs`

**Interfaces:**
- Produces (exact names, used by Tasks 3–5):

```ts
export type ShopTab = 'head' | 'top' | 'bottom' | 'shoes' | 'scene'
export const shopTabs: readonly { id: ShopTab; label: string }[]
// labels in order: 'หมวก & หัว', 'เสื้อ', 'กางเกง', 'รองเท้า', 'ฉากบ้าน'
export type CatalogEntry = {
  id: string; tab: ShopTab; name: string
  art: string            // card image path
  overlay?: string       // try-on image drawn on the avatar
  description: string    // modal line under the name
  comingSoon?: boolean   // shown but not selectable
  fallbackPrice?: number // shown only when comingSoon
}
export const shopCatalog: readonly CatalogEntry[]
export type ShopItem = { id: string; slot: string; name: string; price_coins: number | null; owned: boolean; equipped: boolean }
export type ShopCard = CatalogEntry & { price: number | null; owned: boolean; equipped: boolean }
export type HomeScene = 'living-room' | 'cafe'
export function sceneKey(itemId: string): HomeScene | null   // 'scene-living-room'→'living-room', 'scene-cafe'→'cafe', else null
export function shopCards(tab: ShopTab, items: readonly ShopItem[], appliedScene: HomeScene): ShopCard[]
export function purchaseSummary(price: number, balance: number): { after: number; enough: boolean }
```

- Catalog contents, in this order (art paths under `/assets/shop/`):
  - head: `hat-beret` `item-hat-beret.svg`; `scarf-red` `item-scarf-red.svg`; `flower-clip` `item-flower-clip.svg`; `hat-beanie` `item-beanie.svg` with `overlay: '/assets/shop/overlay-beanie.svg'` and description `หมวด หมวก & หัว · อุ่น ๆ สำหรับหน้าหนาว`; `cat-ears` `item-cat-ears.svg`; `round-glasses` `item-round-glasses.svg`. Description for head items without one above: `หมวด หมวก & หัว`.
  - scene (description `ฉากบ้าน · ใช้ได้เฉพาะหน้าบ้าน`): `scene-living-room` `thumb-living-room.svg`; `scene-cafe` `thumb-cafe.svg`; then comingSoon: `scene-garden` สวนหลังบ้าน `thumb-garden.svg` 250; `scene-attic` ห้องใต้หลังคา `thumb-attic.svg` 250; `scene-seaside` ริมทะเล `thumb-seaside.svg` 300; `scene-library` ห้องสมุดเงียบ ๆ `thumb-library.svg` 350. (These four have no full scene art yet, so they cannot be sold.)
- `shopCards` rules: keep catalog order; take `price`/`owned`/`equipped` from the matching server item; drop non-comingSoon entries with no server item; comingSoon entries get `price: fallbackPrice, owned: false, equipped: false`; for `tab === 'scene'`, `equipped = sceneKey(id) === appliedScene` and `scene-living-room` is always `owned`. Server items not in the catalog never appear. Tabs `top`/`bottom`/`shoes` return `[]`.

- [ ] **Step 1: Write failing tests** in `tests/server/shop.test.mjs` (import from `'../../src/lib/shop-catalog.ts'`):
  - `purchaseSummary(150, 1250)` → `{ after: 1100, enough: true }`; `purchaseSummary(300, 200)` → `{ after: -100, enough: false }`; `purchaseSummary(150, 150)` → `{ after: 0, enough: true }`
  - `shopCards('head', items, 'living-room')` where `items` holds `hat-beanie` (150, not owned), `scarf-red` (owned), `hat-1` (free, owned) and `outfit-cloud` → ids are `['scarf-red','hat-beanie']` and the beanie card has `price 150, owned false`
  - an owned coin item (`flower-clip`, `owned: true`) keeps `owned: true`
  - `shopCards('scene', [scene-cafe owned:false price 300], 'cafe')` (no living-room row in the input) → ids `['scene-cafe','scene-garden','scene-attic','scene-seaside','scene-library']`, cafe `equipped: true`, garden `comingSoon: true, price: 250`
  - with a `scene-living-room` server row added and `appliedScene 'living-room'`, living-room card is `owned: true, equipped: true`
  - `shopCards('top', items, 'living-room')` → `[]`
- [ ] **Step 2:** `npm.cmd run test:server` → fails (module missing).
- [ ] **Step 3:** Implement `src/lib/shop-catalog.ts` with the interfaces above.
- [ ] **Step 4:** `npm.cmd run test:server` → all pass.
- [ ] **Step 5: Commit** `"Add shop catalog model"`.

### Task 3: Browse screen (frames 04 and 24)

**Files:**
- Rewrite: `src/components/shop/shop.tsx` (keep the export `Shop`)
- Create: `src/components/shop/shop.css`
- Modify: `src/components/entry/visuals.tsx` (`Character` hat rendering)

**Interfaces:**
- Consumes: everything from Task 2; `api`, `errorMessage`, `hasBackend`, `browserClient` from `src/lib/client/supabase`; `TopBar` (use `variant="shop"`) and `Character` from `src/components/entry/visuals`; `Profile` from `src/lib/client/model`.
- Data: `GET shop` → `{ items: ShopItem[]; balance: number }`. Profile: `api<{ profile: Profile }>('profile/init', {})` (returns the existing profile). Applied scene: `localStorage['mingle-home-scene:' + profile.id] === 'cafe' ? 'cafe' : 'living-room'` (same key as `lobby.tsx:60` and `space/scenes.tsx`).
- Component state: `tab: ShopTab` (default `'head'`), `selectedId: string | null`, `busy: boolean`, `notice`, `error`, `confirm: ShopCard | null` (used in Task 4).

**Layout (all px, page 1440 × 900, wrapper `.shop-screen` with `position: relative; min-height: 900px; background: var(--shop-cream)`):**
- Top bar: existing `TopBar variant="shop"` with `balance`.
- **Stage, head tabs (frame 04):** full-page background `fitting-room-full.svg` (1440 × 900, behind everything); `fitting-room-stage.svg` at left 32, top 88, 800 × 780; `spotlight.svg` at left 312, top 155, 368 × 634; avatar box (`<Character>` of the profile, with the selected item's `overlay` drawn on top) at left 332, top 305, 333 × 500; beanie overlay 120 × 84 at left 100, top 0 inside the avatar box; name pill + smile button row at left 423, top 255, gap 10. Name pill: brown bg, 1.5px brown border, height 45, padding 6/16, radius 999, Mali 600 20px/22px, cream text, text = profile alias. Smile button: soft bg, 1.5px brown border, padding 8, radius 999, `smile.svg` 26 × 26, `aria-label="ส่งอีโมจิ"`, no action.
- Preview label at left 56, top 112: soft bg, 1.5px brown border, radius 999, padding 8/16, Mali 600 14px/20px brown. Text `ลองใส่อยู่: {name}` for the selected head item; hidden when nothing is selected.
- **Stage, scene tab (frame 24):** box at left 32, top 88, 800 × 780, 2px brown border, radius 24, `overflow: hidden`. Background image: `/assets/my-space/cafe.svg` for cafe, `/assets/scenes/lobby/scene-furniture.svg` for living room (both used by the lobby today). Avatar centred near the bottom. Preview label inside the box at right 22, top 22: `ลองฉากอยู่: {name}`.
- **Panel:** left 856, top 88, 552 × 780, soft bg, 2px `--shop-border` border, radius 24, padding 32, column, gap 20.
  - Header row: left column title `ร้านค้า` (Chakra Petch 700, 32px/44px, brown) and subtitle `ของแต่งตัวและฉากบ้าน ไม่ต้องจ่ายเพื่อเข้าห้องคุย` (Mali 400, 14px/22px, muted); right coin pill: lyel bg, 1.5px brown border, radius 999, padding 8/14, gap 8, `coin.svg` 22 × 22, Mali 600 15px/22px, balance formatted with `toLocaleString('th-TH')`.
  - Tabs (`role="tablist"`, buttons `role="tab"` + `aria-selected`): cream bg, 1.5px border-colour border, radius 14, padding 4, gap 4. Each tab flex 1, padding 8/10, radius 10, Mali 500 14px/20px brown; selected tab brown bg, cream text, Mali 600.
  - Grid: `display: flex; flex-wrap: wrap; gap: 12px`. Card = `<button aria-pressed>` 150 wide, padding 12, column, gap 8, cream bg, 1.5px border-colour border, radius 18 (scene cards radius 16); selected card lyel bg and 2px brown border.
    - Head card: art box (soft bg, radius 12, padding 18 0, centred 64 × 64 art); name Mali 600 15px/22px brown; status: equipped → red pill `ใส่อยู่` (red bg, soft text, padding 2/10, Mali 600 12px/18px); owned → outline pill `มีแล้ว` (1.2px brown border, brown text); else price row `coin-small.svg` 16 + Mali 700 14px/20px, gap 4.
    - Scene card: thumb 126 × 84 (no art box); name Mali 600 14px/20px; status: applied → pill `มีแล้ว · ใช้อยู่` (soft bg, 1px border-colour border, muted text, Mali 600 12px/18px); owned → `มีแล้ว` pill as above; comingSoon → same muted pill with `เร็ว ๆ นี้` *(not in Figma)* and the card `disabled`; else price row with gap 6, Mali 600.
  - Scene tab only: note box under the grid: cream bg, padding 8/12, radius 12, Mali 400 13px/20px muted: `ฉากใช้ได้เฉพาะหน้าบ้าน ส่วนห้องคุยจะเป็นฉากตามสถานที่ที่เลือก`.
  - Tabs `top`/`bottom`/`shoes`: grid replaced by a muted line `ยังไม่มีของในหมวดนี้ เร็ว ๆ นี้` *(not in Figma)*.
  - Flexible spacer, then the actions row (gap 12). Secondary button: soft bg, 1.5px brown border, radius 16, padding 16/24, Mali 600 16px/24px brown. Primary: flex 1, brown bg, cream text, same type. Labels:

| Tab | Selected card | Secondary | Primary |
|---|---|---|---|
| head | none | `ถอดออก` (enabled only if a hat is equipped) | disabled `เลือกของที่อยากลอง` *(not in Figma)* |
| head | not owned | `ถอดออก` | `ซื้อ {price} เหรียญ` → opens modal (Task 4) |
| head | owned, not equipped | `ถอดออก` | `ใส่เลย` *(not in Figma)* → `POST shop/equip {slot:'hat', itemId}` |
| head | equipped | `ถอดออก` | disabled `ใส่อยู่` |
| scene | not owned | `กลับฉากเดิม` (resets selection to the applied scene) | `ซื้อฉากนี้ · {price} เหรียญ` → modal |
| scene | owned, not applied | `กลับฉากเดิม` | `ใช้ฉากนี้` *(not in Figma)* → write the localStorage key, update applied scene |
| scene | applied | `กลับฉากเดิม` | disabled `ใช้อยู่` *(not in Figma)* |

  - `ถอดออก` calls `POST shop/equip {slot:'hat', itemId:null}`.
  - Errors and notices render inside the panel above the actions row (`role="alert"` / `role="status"`), using `errorMessage`. Keep the existing `/topup` link when the error is `insufficient-coins`.
- **Character:** in `visuals.tsx`, when `avatar.hat` is a catalog id, draw that entry's `overlay` as `<img className="buddy-hat-art">` (and nothing if it has no overlay) instead of the glyph; keep the old glyphs for `hat-1`, `hat-2`, `hat-3`, `hat-star`. Position the overlay so it sits on the head like `04-browse.png`.

- [ ] **Step 1:** Rewrite `shop.tsx` and write `shop.css` per the layout above.
- [ ] **Step 2:** Update `Character` in `visuals.tsx`.
- [ ] **Step 3:** `npm.cmd run typecheck` → exit 0; `npm.cmd test` → pass.
- [ ] **Step 4: Verify in the browser** at 1440 × 900 (dev server: use the one already on `http://localhost:3000` if it is running; otherwise `npm.cmd run dev`). Open `/shop` while signed in. Screenshot the head tab with `หมวกไหมพรม` selected and compare with `shop-figma/04-browse.png`; screenshot the scene tab with `คาเฟ่อบอุ่น` selected and compare with `24-scenes.png`. Fix any difference in position, size, colour or copy. Also check signed-out: the panel shows the Thai error. If you cannot sign in, stop and report BLOCKED with what you saw.
- [ ] **Step 5: Commit** `"Rebuild shop browse screen to match Figma"`.

### Task 4: Purchase confirm modal (frame 22)

**Files:**
- Create: `src/components/shop/purchase-modal.tsx`
- Modify: `src/components/shop/shop.tsx`, `src/components/shop/shop.css`

**Interfaces:**
- Consumes: `ShopCard`, `purchaseSummary` (Task 2).
- Produces: `export function PurchaseModal({ card, balance, busy, onCancel, onConfirm }: { card: ShopCard; balance: number; busy: boolean; onCancel: () => void; onConfirm: () => void }): JSX.Element`

**Layout:** full-page dim layer (brown at 50% opacity). Dialog (`role="dialog"`, `aria-modal="true"`, `aria-labelledby` the title) 500 wide, centred over the page (design position left 470, top 187), soft bg, 2px brown border, radius 24, padding 32, column, gap 18, shadow `0 8px 24px #4a332640`.
- Header: title `เอาอันนี้ไหม` (Chakra Petch 700, 28px/36px, brown); subtitle `ตรวจดูก่อนนะ ซื้อแล้วใส่ได้ทันที` (Mali 400, 14px/22px, muted); close pill on the right `ปิด` (1.5px border-colour border, radius 999, padding 6/12, Mali 600 14px/20px) → `onCancel`.
- Item row: lyel bg, 1.5px brown border, radius 20, padding 16/18, gap 18. Image box 120 × 96, soft bg, radius 16, containing `card.overlay ?? card.art` (overlay at 120 × 84, top 6). Name Chakra Petch 600 24px/32px brown; description Mali 400 14px/22px muted.
- Summary: cream bg, 1.5px border-colour border, radius 16, padding 14/18, gap 10; three rows with label left and value right: `ราคา` (Mali 500) / `{price} เหรียญ` (Mali 400); `เหรียญตอนนี้` (500) / `{balance}` (400); `หลังซื้อเหลือ` (600) / `{after} เหรียญ` (700). All 15px/22px brown. Numbers use `toLocaleString('th-TH')`. When `enough` is false the last value is `เหรียญไม่พอ` *(not in Figma)* in red.
- Actions (gap 12): secondary `ไว้ก่อน` → `onCancel`; primary `ซื้อเลย · {price} เหรียญ` → `onConfirm`. When `enough` is false the primary is a `<Link href="/topup">` labelled `เติมเหรียญ` *(not in Figma)*. Both disabled while `busy`.
- Escape key and the dim layer call `onCancel` (not while `busy`). Focus the primary button on open.

**Flow in `shop.tsx`:** primary buy button sets `confirm = card`. `onConfirm`: `POST shop/buy {itemId}` → update balance and mark the item owned; then for head items `POST shop/equip {slot:'hat', itemId}` and mark it equipped, for scenes write the localStorage key; close the modal; notice `ได้{name}แล้ว ใส่ให้เลยนะ` *(not in Figma)* for head, `ได้{name}แล้ว ใช้เป็นฉากหน้าบ้านแล้ว` *(not in Figma)* for scenes. On error keep the modal open and show `errorMessage(problem)` inside it.

- [ ] **Step 1:** Write `purchase-modal.tsx` and its CSS.
- [ ] **Step 2:** Wire the flow into `shop.tsx`.
- [ ] **Step 3:** `npm.cmd run typecheck` and `npm.cmd test` → pass.
- [ ] **Step 4: Verify in the browser** at 1440 × 900: select `หมวกไหมพรม`, press `ซื้อ 150 เหรียญ`, screenshot and compare with `shop-figma/22-confirm.png` (the modal and dim layer; frame 22's boxed stage behind it is an older layout, keep the frame 04 stage). Check: `ไว้ก่อน`, `ปิด`, Escape and the dim layer all close it; double-clicking `ซื้อเลย` sends one request (Network panel); with a balance below the price the button reads `เติมเหรียญ`. Only press `ซื้อเลย` on a test account; it spends real coins in the dev database.
- [ ] **Step 5: Commit** `"Add shop purchase confirmation modal"`.

### Task 5: Clean up

**Files:** Modify `src/app/globals.css` (remove now-unused `.shop-*`, `.product-*`, `.coin-balance`, `.owned-label` rules only if nothing else uses them: check with a search over `src/` first).

- [ ] **Step 1:** Remove the unused rules.
- [ ] **Step 2:** `npm.cmd run typecheck`, `npm.cmd test`, `npm.cmd run build` → all pass.
- [ ] **Step 3:** Re-take the three screenshots from Tasks 3–4 to confirm nothing changed.
- [ ] **Step 4: Commit** `"Remove old shop styles"`.

## Not in scope

- Selling tops, trousers or shoes (Figma shows no items for those tabs).
- The four coming-soon scenes (no full scene art exists yet).
- Try-on overlays for items other than `หมวกไหมพรม` (Figma provides only that overlay).
- Applying the new migration to the hosted Supabase project. That needs the owner.
