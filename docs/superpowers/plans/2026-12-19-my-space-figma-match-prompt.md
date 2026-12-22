# Prompt for Haiku: make "พื้นที่ของฉัน" (My Space) match Figma

You are fixing visual and content mismatches between the My Space pages and their Figma frames.
Work only on what is listed. Do not redesign anything. When a number below says "Figma", it is the
exact target. Measured "Live" values are from the running app at a 1440 x 900 viewport.

## Setup (do this first)

1. `git fetch origin` then `git switch -c feat/my-space-figma-match origin/master`. Never commit to
   `master`. Never push. Never force-push. Do not touch `.github/workflows/deploy.yml` or `fnox.toml`.
2. Read `AGENTS.md` / `.agents/AGENTS.md` once. This repo is Next.js 16 + React 19 + TypeScript +
   plain CSS (no Tailwind). Do not add dependencies.
3. The dev server may already run on http://localhost:3000. If not, start it with
   `npm.cmd run dev` (port 3000) in the background.
4. Files you will mostly edit:
   - `src/app/settings/page.tsx` (tabs: profile / wardrobe / scenes / settings)
   - `src/components/space/wardrobe.tsx`, `scenes.tsx`, `space.css`, `panels.css`
   - `src/components/entry/visuals.tsx` (Character, HatMark) only if needed
   - `src/lib/shop-catalog.ts` (catalog model, already exists, do not change its exports)
   - Assets already in `public/assets/shop/`: `item-hat-beret.svg`, `item-scarf-red.svg`,
     `item-flower-clip.svg`, `item-beanie.svg`, `item-cat-ears.svg`, `item-round-glasses.svg`,
     `thumb-*.svg`, `smile.svg`, `coin.svg`. Reuse them. Do not redraw or inline them.
5. Figma (read-only reference, only if you have Figma tools): file key `T9HFKqBGna1svLgcDXzZuF`.
   Frames (all 1440 x 900): 25 profile `184:44`, 26 wardrobe `282:1143`, 27 scenes `184:480`,
   28 settings `184:693`. Everything you need is already in the tables below, so Figma access is optional.

## How to measure and verify

- Set the browser viewport to exactly 1440 x 900. Open `/settings`, `/settings?tab=wardrobe`,
  `/settings?tab=scenes`, `/settings?tab=settings`. The user is already signed in on this dev server.
- Hide the scrollbar before measuring: `document.documentElement.style.overflow='hidden'`.
- Compare `getBoundingClientRect()` numbers, rounded, against the tables.
- IMPORTANT: computed border widths are snapped to device pixels (this machine has devicePixelRatio 1.25,
  so 1.5px reads as 0.8px and 2px reads as 1.6px). Read border widths from the CSS source, never from
  `getComputedStyle`. The source already uses 1.5px / 2px correctly. Do not "fix" borders.
- The dev database does not have the new shop catalog migration, so `/api/shop` returns no hat items.
  To check wardrobe cards, override `window.fetch` in the page for `/api/shop` (GET) to return items
  shaped like the real API: `{ items: [{id, slot:'hat', name, price_coins, owned, equipped}], balance: 1250 }`
  using ids `hat-beret` (owned, equipped), `scarf-red` (owned), `hat-beanie` (owned). Block `POST /api/shop/*`
  with a 400 so nothing is bought or changed. Never click any real purchase button.
- Take a screenshot of each tab and compare it with the descriptions below.

## Global rules for all four tabs

| What | Figma | Live | Fix |
|---|---|---|---|
| "← กลับหน้าแรก" text | 14px / 22px, weight 600, color #806b5a | 15px / 22px, weight 500 | change to Figma values on every tab |
| Title "พื้นที่ของฉัน" | 28px / 56px Chakra Petch 700 | same | keep |
| Side menu box | 256 wide, 662 tall, gap 4, padding 16 12, radius 24 | matches | keep |
| Menu rows | 48 tall (active 52), icon 24, text 16/24 | matches | keep |

Per-tab position of back link (top-left x,y) and title (x,y) and side menu (x,y):

| Tab | Back link | Title | Side menu | Live problem |
|---|---|---|---|---|
| profile (25) | 42,105 | 42,130 | 32,197 | none |
| wardrobe (26) | 32,72 | 32,97 | 32,174 | title and back link start at x=41, must be x=32; back link y 71 -> 72 |
| scenes (27) | 42,109 | 42,137 | 32,193 | title y=134 -> 137; side menu y=197 -> 193 (verify first) |
| settings (28) | 78,114 | 78,139 | 68,206 | none |

## Tab 1: profile (`/settings`, Figma frame 25)

Panel is already correct: x321 y114, 1072 x 745. Fix only:

- Heading "โปรไฟล์เรา": Chakra Petch 700, **32px** / 44px (live 34px). In Figma it is centered over the
  avatar, whose center is x=830 (live avatar center is already ~829, but live heading is centered on the
  whole panel at x=857). Center the heading on the avatar column.
- Text field and textarea text: Mali **400** (Regular) 16/24 (live 500).
- Interest chips: 15px / 22px; padding 8px 14px; height 38 (live 16px, padding 6x16, height 40).
  Unselected: bg #fffaf2, border 1.5px #ddcdb9, weight 500. Selected: bg #f9deda, border 2px #e55251,
  weight 600, with a 16px check icon (`icon/check`) before the label, gap 6.
  Live selected bg is #fce5df and padding is 15.5px; use the Figma values.
- "บันทึก" button text color: #fff3e0 (live #fffaf2).
- Leave the avatar circle (169 x 165, 1.5px brown border, bg #fff0b5) as is.

## Tab 2: wardrobe (`/settings?tab=wardrobe`, Figma frame 26) - the biggest gap

Panel is already correct: x856 y88, 552 x 780. Avatar (385,236,347x520), name tag above head and
name under feet already match; do not move them.

1. **Items shown.** Figma lists the shop catalog hats the user owns: "หมวกเบเรต์" (equipped, red "ใส่อยู่"
   pill), "ผ้าพันคอแดง" ("มีแล้ว" outline pill), "หมวกไหมพรม" ("เพิ่งซื้อ" outline pill = bought recently, or just
   "มีแล้ว" if you have no recency data). Live shows the legacy `starterHats` (หมวกดอกไม้ / ประกาย / พระจันทร์)
   from `wardrobe.tsx` plus ★. Change the hat list to: every item from `GET /api/shop` with `slot === 'hat'`
   and `owned === true`, using display names and art from `src/lib/shop-catalog.ts` (`shopCatalog`, `shopCards`).
   Keep a legacy hat card ONLY when the user's current `avatar.hat` is one of the old ids, so nothing
   disappears from an existing account. Free items (beret, scarf) are owned by everyone: handle them the same
   way `src/components/shop/shop.tsx` does when it equips a free item (read it and reuse the logic; also read
   `src/app/api/shop/equip/route.ts`).
2. **Card art.** Each card shows the item's svg (64 x 64) centered in a white (#fffaf2) box. Live shows empty
   white boxes. Use `/assets/shop/item-*.svg` from the catalog entry.
3. **Card size.** Card: 150 wide, padding 12, radius 18, gap 8, three per row with 12px gaps (live is 154 wide).
   Art box: radius 12, padding 18 0 (art 64). Name: 15px / 22px, weight 600. Status pill: 12px / 18px, weight 600,
   padding 2 10. Equipped card: bg #fff0b5, border 2px #4b3427, red pill (#e55251, text #fffaf2).
   Other cards: bg #fff3e0, border 1.5px #ddcdb9, outline pill border 1.2px #4b3427.
4. **Typography.**
   - "ตัวละคร" label: Chakra Petch 600, 18px / 26px (live Mali 17px/24).
   - Character chips (ผู้ชาย / ผู้หญิง): 15px / 22px, padding 8 14, height 38; selected has bg #f9deda,
     border 2px #e55251, check icon 16px; weight 600 selected / 500 not.
   - Category tabs row: padding 4, radius 14, bg #fff3e0, border 1.5px #ddcdb9; each tab padding 8 10,
     text 14px / 20px, **tab height 36** (live 41); selected tab bg #4b3427, text color **#fff3e0** (live #fffaf2),
     weight 600; unselected weight 500. Figma shows 4 tabs: หมวก & หัว, เสื้อ, กางเกง, รองเท้า.
   - Buttons: ยกเลิก 99 x 56 and บันทึกชุดนี้ fills the rest, text 16px / 24px (live line-height 22px).
     Colors already match. The disabled look when nothing is changed is expected.
5. **Hat on the character.** Equipped catalog hat must render through `HatMark` / `.buddy-hat-art`
   (already supported in `visuals.tsx`). Figma overlay box is 125 x 88 at (496,238); the shared
   `.buddy-hat-art` rule (36% wide, top 1.5%) is close, so reuse it and only adjust `.space-avatar .buddy-hat-art`
   if the rendered box is off by more than 3px.
6. Nickname pill under feet: height 34 (live 38): 15px / 22px, padding 6 16.
7. Do not touch the "frame / bubble style" block ("แบบ 1-3", "บันทึกรูปแบบ") that exists below the panel.
   Figma does not show it, but it is working functionality. Only make sure it does not overlap the 780px panel.

## Tab 3: scenes (`/settings?tab=scenes`, Figma frame 27)

Scene box (32,88, 800 x 780, border 2px brown, radius 24) and panel (856,88, 552 x 780) already match.

- **Duplicate name/emoji.** Live shows two smile buttons and an overlapping extra name pill above the avatar
  (see `scenes.tsx` / `.space-avatar` and `Character`). Figma has exactly one: name pill "ชาเย็น" (20px / 22px,
  weight 600, height 45, padding 6 16, bg #4b3427, text #fff3e0) + one emoji button (white circle, 1.5px brown
  border, 26px `smile.svg`, padding 8), gap 10, at about x=496 y=307. Find why two render and keep one.
- **Preview label**: text "พรีวิว : คาเฟ่อบอุ่น" (colon, not "·"), 14px / 20px, weight 600, padding 8 16,
  bg #fffaf2, border 1.5px #4b3427, at (628,107). Live is "พรีวิว · ..." 15px / 22px.
- **Avatar** inside the scene: Figma 333 x 500 at abs (412,335). Live 347 x 500 at (403,333). Use Figma size/position.
- **Scene cards**: 150 wide (live 154), padding 12, radius 16, thumb 126 x 84 (live 128 x 84), name 14px / 20px
  weight 600, pill 12px / 18px. Applied card: bg #fff3e0 + border 1.5px #ddcdb9 + red "ใช้อยู่" pill. Selected/previewed card:
  bg #fff0b5 + border 2px #4b3427. "ดูฉากเพิ่ม / ในร้านค้า" tile: 150 x 168, dashed 1.5px #ddcdb9, bg #fffaf2,
  radius 16, "+" in Chakra Petch 700 **28px** / 32px (live 30px), label 14px / 20px weight 600 muted.
  Status text for a scene the user does not own may stay "ยังไม่มี" (data-dependent).
- **Note box**: text 13px / 20px (live 14px), padding 8 12, radius 12, bg #fff3e0, color #806b5a.
- Buttons already match (99 x 56, rest fills).

## Tab 4: settings (`/settings?tab=settings`, Figma frame 28)

Almost everything already matches. Fix only:

- "ตั้งค่า" heading: **32px** / 44px (live 34px).
- Subtitle "บัญชี ความเป็นส่วนตัว และความช่วยเหลือ": Mali **400**, **14px** / 22px, color #806b5a (live 16px, 500).
- "ยังไม่ได้ตั้ง": 14px / 22px, weight 400, color #e55251 (live 15px, 500).
- Row chevrons "›": 14px / 22px, weight 400, color #806b5a (live 15px, brown).
- Row labels: 15px with line-height exactly 22px (live 22.5px).

## Do not change

Border widths in source, the lobby/shop pages, `.github/`, `supabase/`, API routes, and anything not listed.
If a listed item conflicts with working behavior (for example a legacy equipped hat), keep the behavior and
mention it in your report.

## Finish

1. `npx tsc --noEmit` must pass and `npm test` must stay green (9 server tests plus the data tests).
2. Re-measure every item above and compare to the tables. Fix remaining differences. Hat and card art must
   be non-empty files rendered at the right size.
3. Commit in small commits (one per tab is fine) on `feat/my-space-figma-match`. Plain messages, no attribution
   lines, no "Co-Authored-By". Do not push.
4. Report back: for each table row, `Figma vs before vs after` numbers, anything you could not match and why,
   and any behavior you kept on purpose.
