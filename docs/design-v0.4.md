# QWScope — Design v0.4 (Cloudflare Workers + Supabase)

เดดไลน์: 10:00 น. เสาร์ 12 ธ.ค. 2026 (เวลาไทย) · ส่ง: ลิงก์ที่ใช้ได้จริง (`*.workers.dev`) + repo

> ✅ = ตกลงแล้ว · 🟡 = ค่าตั้งต้นที่ผมใส่เอง (ยังไม่ได้ยืนยัน แก้ได้) · ⛔ = ยังค้าง

---

## 0. สรุปการตัดสินใจ

### Stack
| เรื่อง | ข้อสรุป | |
|---|---|---|
| รูปแบบ | **Monolith**: Next.js (App Router, TypeScript) ตัวเดียว ทำทั้งหน้าเว็บ + API (Route Handlers) ไม่แยก backend | ✅ |
| Hosting | **Cloudflare Workers (Paid $5/เดือน)** รัน Next.js ผ่าน **OpenNext** (`@opennextjs/cloudflare`) — SSR, RSC, Route Handlers, middleware ได้ครบ (Node runtime + `nodejs_compat` ห้ามใช้ `runtime = 'edge'`) · เปิด **Smart Placement** ให้ worker รันใกล้ Supabase สิงคโปร์ · ใช้ `ชื่อ.workers.dev` ผูก domain ทีหลังได้ (domain ต้องใช้ DNS ของ Cloudflare) | ✅ |
| Database | **Supabase Postgres** region `ap-southeast-1` (สิงคโปร์) — spec เดิม "ไม่ใช้ Postgres" ถูกยกเลิก | ✅ |
| Auth | **Supabase Auth — Google** อย่างเดียว · guest แต่งตัวได้ เก็บชุดใน localStorage | ✅ |
| Realtime | **Supabase Realtime**: `postgres_changes` (ข้อความ, การจับคู่, สถานะห้อง) + Presence (โชว์ออนไลน์ทันที) | ✅ |
| จับคู่ | **Postgres function** + `pg_advisory_xact_lock` ต่อ location → ไม่มีทางจับคนซ้ำ | ✅ |
| งานตั้งเวลา | **pg_cron** ทุก 10 วิ (sweep) + ทุกชั่วโมง (ลบ report หมดอายุ / recent) | ✅ |
| ข้อความ | ตารางชั่วคราว ผูกกับห้อง `ON DELETE CASCADE` ปิดห้อง = ลบหมด | ✅ |
| AI | OpenRouter รุ่นฟรี เฉพาะ icebreaker · timeout **15 วิ** · ล่ม/โควตาหมด → mock · ไม่เติมเงิน | ✅ |
| ตัวกรอง | rule-based ใน TypeScript (ไม่ใช้ AI) | ✅ |
| ร้าน + เหรียญ | **ระบบเหรียญ**: เติมเงินผ่าน Stripe Checkout (test mode) ได้เหรียญ → ใช้เหรียญซื้อของในร้าน · แพ็ก ฿35 = 100, ฿99 = 330 (300+30), ฿199 = 700 (600+100) · ของราคา 50–300 เหรียญ · **ไม่แจกเหรียญฟรี** · ไม่มี loot box · ทำจริงถ้าเหลือเวลา ตัดสินใจตอน 07:00 | ✅ |
| ลำดับเวลา | deploy ครั้งแรก **04:30** | ✅ |
| ชื่อ worker | `mingle` (ชื่อ worker ใส่จุดไม่ได้) → `mingle.<บัญชี>.workers.dev` · `mingle.in.th` เป็น custom domain ภายหลัง | 🟡 |
| หน้าจอ | **Desktop เท่านั้น** (กว้างขั้นต่ำ ~1280px) · เปิดจากมือถือ/แท็บเล็ต → หน้า "กรุณาใช้งานผ่านคอมพิวเตอร์" เข้าแชทไม่ได้ | ✅ |
| Terms / Privacy | หน้า `/terms` ผมร่างภาษาไทย (18+, ไม่เก็บประวัติแชท, report เก็บ 7 วัน, AI ส่งข้อความไปผู้ให้บริการภายนอก + ปิดได้) + เหรียญคืนเงินไม่ได้และไม่มีมูลค่าเป็นเงินจริง) คุณตรวจก่อนเดโม | ✅ |
| Admin | ไม่มีหน้า admin · ดู report และ insert `bans` เองใน Supabase Table Editor | ✅ |

### ผู้ใช้
| เรื่อง | ข้อสรุป | |
|---|---|---|
| Login แล้วมีชุดค้างใน localStorage | บัญชียังไม่มีตัวละคร → ย้ายชุดเข้า · มีแล้ว → **บัญชีชนะ** ล้าง localStorage | ✅ |
| 18+ | ติ๊กครั้งเดียวหลัง login ครั้งแรก เก็บ `age_confirmed_at` | ✅ |
| Alias | คงที่ต่อบัญชี ตั้งเอง 2–20 ตัวอักษร ผ่านตัวกรอง ซ้ำได้ ไม่มี tag ตั้งต้นสุ่ม สัตว์+สี แก้ได้นอกแชท | ✅ |
| อีกฝั่งเห็นอะไร | alias + avatar เท่านั้น (ห้องใช้ slot `a`/`b` แทน user id) | ✅ |
| หลายแท็บ | 1 user = 1 แท็บที่ใช้งาน แท็บใหม่ชนะ แท็บเก่าขึ้น "เปิดอยู่ที่แท็บอื่น" | ✅ |
| Avatar | 4 ช่อง: หมวก, ชุด, กรอบ, ธีม bubble · ช่องละ 3 ชิ้นฟรี · ช่วงรอ asset ใช้อิโมจิ/รูปทรงง่าย เก็บเป็น item id | ✅ |
| ตั้งค่า AI | `ai_enabled` เปิดเป็นค่าเริ่มต้น แจ้งในหน้ายืนยัน 18+ พร้อมลิงก์ Terms · ปิดได้ในตั้งค่า | ✅ |

### จับคู่
| เรื่อง | ข้อสรุป | |
|---|---|---|
| Location / Interest | placeholder ใน config ไฟล์เดียว: คาเฟ่, ชายหาด, ห้องสมุด, ดาดฟ้ายามค่ำ / เพลง, หนัง/ซีรีส์, เกม, กีฬา, อาหาร, ท่องเที่ยว, เทคโนโลยี, ศิลปะ/การ์ตูน · asset ฉากจากทีม design ก่อน 07:00 | ✅ |
| กติกา | **location ต้องตรง** · interest ทับ ≥1 ได้ก่อน ไม่มีก็คนที่รอนานสุดใน loc นั้น **ทันที** | ✅ |
| ครบ 15 วิ (loc ตัวเองว่าง) | ป๊อปอัป "ที่ X มีคนรอ N คน ย้ายไปไหม?" X = loc ที่**คนรอคิว**เยอะสุด (ไม่นับคนที่ block/เพิ่งคุย) เลขอัปเดตสด | ✅ |
| กด "ย้าย" | **จับคู่กับคนที่รอใน X ทันที** (คุยในฉาก X) ถ้า X ว่างไปแล้ว → ย้ายไปรอใน X · กันเคสสองคนสลับที่กัน | ✅ |
| ไม่ย้าย | รอต่อ ไม่ถามซ้ำ มีปุ่ม "ย้าย" ให้กดเอง | ✅ |
| ทุก loc ว่าง | ไม่ขึ้นป๊อปอัป รอต่อ · **ไม่มีสวน** | ✅ |
| รอนานเกิน | รอรวม 2 นาทีไม่เจอ → ออกจากคิว "ตอนนี้ยังไม่มีใคร" + ลองใหม่ | ✅ |
| หาคนใหม่ | หลังข้าม/อีกฝั่งออก ปุ่ม "หาคนใหม่" เข้าคิวทันทีด้วย location + interest เดิม มีปุ่ม "เปลี่ยนการตั้งค่า" แยก | ✅ |
| กันจับซ้ำ | คนที่เพิ่งคุย **1 ชม.** · block **ถาวร** · ban ตรวจก่อนเข้าคิว | ✅ |

### ห้องแชท
| เรื่อง | ข้อสรุป | |
|---|---|---|
| ออก vs หลุด | ออก/ข้าม/block = จบทันที อีกฝั่งเห็น "อีกฝั่งออกไปแล้ว" · หลุดเน็ต = รอ 60 วิ ไม่ทันถือว่าออก · ไม่เหลือใคร = ลบห้อง | ✅ |
| ไม่เคลื่อนไหว | **นับแยกรายคน** · ส่งข้อความ **หรือกำลังพิมพ์** = ยังอยู่ · 3 นาที → status บน avatar คนนั้น (ทั้งสองฝั่งเห็น, หน้าตารอทีม design ช่วงนี้ใช้ 💤) · 10 นาที → เตะเฉพาะคนนั้น อีกฝั่งเห็น system message "{alias} ถูกนำออกจากห้องเพราะ AFK" + ปุ่มหาคู่ใหม่ · คนโดนเตะกลับเข้าห้องเดิมไม่ได้ · ทั้งคู่ AFK ครบ 10 นาที → ปิดห้อง | ✅ |
| กำลังพิมพ์ | อีกฝั่งเห็น "กำลังพิมพ์..." ผ่าน Realtime broadcast | ✅ |
| ตัวกรอง | 1–500 ตัวอักษร (trim แล้วว่าง = ไม่ส่ง) · 5 ข้อความ/5 วิ · สแปม = ซ้ำ 3 ครั้งติด หรือมีลิงก์ · เบอร์ = ลบช่องว่าง/ขีด/จุด + แปลงเลขไทย แล้วมีตัวเลข ≥9 หลัก → บล็อก + บอกเหตุผล · คำหยาบ → `***` · ตัวกรองพัง = ไม่ส่ง | ✅ |
| ห้าม log เนื้อหา | ห้าม `console.log` ข้อความ log ได้แค่ room id / ผลการกรอง | ✅ |
| Icebreaker | ดูหัวข้อ 2.5 · เห็นทั้งสองฝั่ง · **กดการ์ด = ส่งเป็นข้อความทันที** (ผ่านตัวกรอง, มีป้าย 💡) แล้วการ์ดหายทั้งสองฝั่ง · cooldown 30 วิ/ห้อง **เฉพาะการเรียก AI** · ในห้องมีใครปิด AI → ได้ mock ล้วน (ไม่บอกว่าใครปิด) | ✅ |
| สายด่วน 1323 | **ตัดออก** | ✅ |
| Report | เหตุผล: หยาบคาย/ก่อกวน, เนื้อหาทางเพศ, สแปม/โฆษณา, น่าจะอายุต่ำกว่า 18, อื่น ๆ + ช่องรายละเอียด (ไม่บังคับ ผ่านตัวกรอง) · กดได้ตราบที่ตัวเองยังอยู่ในห้อง · server คัดลอก 50 ข้อความล่าสุดเอง · HMAC user id สองฝั่ง · 1 report/คน/ห้อง · report กันเองเก็บทั้งคู่ · ลบใน 7 วัน | ✅ |

### ⛔ ยังค้าง
1. **Supabase project**: สร้าง (region Singapore) แล้วเปิด Google provider — ต้องมี Google OAuth Client ID/Secret จาก Google Cloud Console (คุณทำเอง)
2. **Cloudflare account + Workers Paid**: คุณสมัคร/ผูกบัตรเอง แล้ว `wrangler login` · deploy จาก CLI (`opennextjs-cloudflare deploy`) ไม่ต้องมี repo
3. **Secrets** (คุณใส่เองด้วย `wrangler secret put`): `SUPABASE_SERVICE_ROLE_KEY`, `OPENROUTER_API_KEY`, `HMAC_SECRET`
4. Domain `mingle.in.th`: `.in.th` ต้องจดผ่าน registrar ไทย (ใช้เอกสาร) ไม่ทันเดโม → เดโมด้วย `.workers.dev` · จดแล้วชี้ nameserver มาที่ Cloudflare จึงผูก Custom Domain ได้
5. Google OAuth consent screen ต้องกด **Publish app** ก่อนเดโม (โหมด Testing login ได้เฉพาะ test users)

---

### เทียบกับ Product Spec v0.7 (message.txt) — 12 ธ.ค. 2026
ยึดดีไซน์นี้เป็นหลัก รับจาก spec เฉพาะ: desktop เท่านั้น (บล็อกมือถือ), กติกาเตะ AFK (system message, กลับเข้าไม่ได้, ทั้งคู่ AFK ปิดห้อง), Terms เรื่องเหรียญ, ตาราง `items` ขยายได้ (เผื่อชุดสำเร็จรูป/หมวกเควส/emote ใน v1)
คงของเรา: logic ใน Next Route Handlers (ไม่ใช้ Edge Functions/monorepo), fallback ป๊อปอัปย้าย loc (ไม่มีสวน), icebreaker forecast + OpenRouter + สวิตช์ปิด AI, `postgres_changes`, alias คงที่ต่อบัญชี, status 3 นาที, rate limit 5/5 วิ, filter TS ฝั่ง server, ตารางข้อความปกติ (ไม่ UNLOGGED), ไม่มีการ์ด 1323, report แบบ HMAC + ban มือ

## 1. ภาพรวมสถาปัตยกรรม

```mermaid
flowchart LR
  U["เบราว์เซอร์"] -->|"หน้าเว็บ + fetch /api/*"| V["Cloudflare Workers<br/>Smart Placement<br/>Next.js via OpenNext<br/>SSR + Route Handlers"]
  U -->|"Google OAuth"| SA["Supabase Auth"]
  U -->|"subscribe: postgres_changes + Presence<br/>อ่านผ่าน RLS"| RT["Supabase Realtime"]
  V -->|"service role<br/>เรียก RPC / insert"| PG[("Supabase Postgres<br/>ap-southeast-1")]
  RT --- PG
  V -->|icebreaker| OR["OpenRouter รุ่นฟรี"]
  CRON["pg_cron ทุก 10 วิ"] --> PG
```

หลักการ:
- **client อ่านอย่างเดียว** (ผ่าน RLS + Realtime) ทุกการเขียนไปที่ `/api/*` ซึ่งตรวจ session ด้วย `@supabase/ssr` แล้วเขียนด้วย service role
- **ตรรกะที่ต้อง atomic อยู่ใน Postgres function** (จับคู่, ออกจากห้อง, sweep) ส่วน Route Handler ทำงานที่ต้องใช้ TS (ตัวกรอง, HMAC, เรียก AI)
- RPC ที่เปลี่ยนสถานะ `REVOKE` จาก `anon`/`authenticated` ให้เรียกได้เฉพาะ `service_role`

---

## 2. Flow

### 2.1 เข้าเว็บ → login → lobby

```mermaid
flowchart TD
  A["เปิดเว็บ"] --> B{"login แล้ว?"}
  B -- ไม่ --> G["โหมด guest: แต่งตัวได้<br/>ชุดเก็บใน localStorage"]
  G -->|"กด คุย / บันทึก"| L["Google Sign-In ผ่าน Supabase Auth"]
  B -- ใช่ --> P
  L --> P{"profiles มีหรือยัง?"}
  P -- ไม่มี --> C["POST /api/profile/init<br/>alias สุ่ม สัตว์+สี<br/>avatar = ชุดใน localStorage ถ้ามี"]
  P -- มี --> W["ใช้ตัวละครของบัญชี (บัญชีชนะ)"]
  C --> X["ล้าง localStorage"]
  W --> X
  X --> AG{"age_confirmed_at?"}
  AG -- ไม่มี --> AC["ติ๊กยืนยัน 18+"] --> LB
  AG -- มี --> LB["Lobby: เลือก location 1 + interest 1-3"]
```

### 2.2 จับคู่

```mermaid
flowchart TD
  S["กด เริ่มหาเพื่อนคุย"] --> J["POST /api/queue/join<br/>ตรวจ ban (HMAC) + ห้องค้าง"]
  J --> FM["RPC find_match(user, loc, interests)<br/>advisory lock ของ loc"]
  FM --> M1{"ในคิว loc เดียวกัน มีคนที่ interest ทับ ≥1?<br/>heartbeat < 20 วิ, ไม่ block, ไม่ได้คุยกันใน 1 ชม."}
  M1 -- มี --> R["ลบคนนั้นออกจากคิว<br/>สร้าง rooms + room_members a/b<br/>บันทึก recent_pairs"]
  M1 -- ไม่มี --> M2{"มีใครก็ได้ในคิว loc นี้?"}
  M2 -- มี --> R
  M2 -- ไม่มี --> Q["insert queue (ตัวเอง)<br/>client ส่ง heartbeat ทุก 10 วิ"]
  R --> CH["ทั้งสองฝั่งเห็น room_members ใหม่<br/>ผ่าน postgres_changes → เข้าห้องแชท"]
  Q -->|"ครบ 15 วิ"| CNT["GET /api/queue/counts<br/>นับคนรอต่อ loc ตัดคนที่ block/recent"]
  CNT --> HAS{"มี loc X ที่มีคนรอ?"}
  HAS -- ไม่มี --> KEEP["รอต่อ ไม่ขึ้นป๊อปอัป<br/>นับใหม่ทุก 3 วิ"]
  KEEP --> HAS
  HAS -- มี --> POP{"ที่ X มีคนรอ N คน ย้ายไปไหม?<br/>ยังอยู่ในคิวเดิม"}
  POP -- "ถูกจับคู่ก่อนตอบ" --> CH
  POP -- ไม่ย้าย --> STAY["รอต่อ ไม่ถามซ้ำ<br/>มีปุ่ม ย้าย"]
  POP -- ย้าย --> MV["RPC move_and_match(user, X)<br/>lock loc เดิม+X เรียงลำดับกัน deadlock<br/>ออกจากคิวเดิม แล้ว find_match ใน X"]
  STAY -->|กดย้าย| MV
  MV -- เจอ --> R
  MV -- "X ว่างไปแล้ว" --> Q
  Q -->|"รอรวม 2 นาที"| EMPTY["ออกจากคิว ตอนนี้ยังไม่มีใคร + ลองใหม่"]
  Q -->|"ยกเลิก / ปิดแท็บ / หลุด"| LQ["POST /api/queue/leave<br/>หรือ heartbeat ขาด > 20 วิ → sweep ลบ"]
```

กันกรณีซ้อน:
- **สองคนจับคนเดียวกัน / สองคนเข้าคิวพร้อมกันแล้วไม่เห็นกัน**: `pg_advisory_xact_lock(hashtext(loc))` ทำให้การจับคู่ใน loc เดียวกันทำทีละรายการ
- **หลุดระหว่างรอ**: ไม่ต้องใช้ onDisconnect matcher ข้ามคนที่ heartbeat เก่ากว่า 20 วิ และ sweep ลบออก
- **หลายแท็บ**: `sessions(user_id, tab_id)` แท็บใหม่เขียนทับ แท็บเก่า subscribe แถวนี้ เห็น tab_id ไม่ตรงก็เลิกทำงาน
- **ย้ายคิวตอนเพิ่งถูกจับคู่**: `move_and_match` ตรวจก่อนว่ายังอยู่ในคิว ถ้าไม่อยู่ (ถูกจับไปแล้ว) ไม่ทำอะไร

### 2.3 สถานะห้องแชท

```mermaid
stateDiagram-v2
  [*] --> Active: สร้างห้อง
  Active --> PartnerOffline: heartbeat อีกฝั่งขาด > 20 วิ / Presence leave
  PartnerOffline --> Active: กลับมาภายใน 60 วิ
  PartnerOffline --> PartnerLeft: เกิน 60 วิ
  Active --> PartnerLeft: อีกฝั่งกด ข้าม/ออก/block
  Active --> PartnerIdle: อีกฝั่งไม่ส่ง/ไม่พิมพ์ 3 นาที (status บน avatar)
  PartnerIdle --> Active: อีกฝั่งพิมพ์/ส่ง
  PartnerIdle --> PartnerLeft: ครบ 10 นาที (เตะอีกฝั่ง + system message AFK)
  PartnerLeft --> Closed: ตัวเองออก
  Closed --> [*]: DELETE rooms (messages ลบตาม cascade)
```

- **ออนไลน์/หลุด**: UI ใช้ Presence ของ channel `room:{id}` (เห็นทันที) ส่วนที่ server ถือเป็นค่าจริงคือ `room_members.last_seen` (heartbeat ทุก 10 วิ)
- **60 วิ**: ฝั่งที่ยังอยู่เรียก `POST /api/room/expire-partner` ตอนครบ 60 วิ server ตรวจ `last_seen` ก่อนยืนยัน และ sweep ทุก 10 วิเป็นตัวสำรอง
- **หลุดพร้อมกันทั้งคู่**: sweep เห็นทั้งสองฝั่ง `last_seen` > 60 วิ → ลบห้อง
- **ส่งข้อความหลังอีกฝั่งออก**: `/api/messages` ปฏิเสธ
- **ไม่เคลื่อนไหว (รายคน)**: `room_members.last_active` อัปเดตเมื่อส่งข้อความ หรือพิมพ์ (client ส่ง `typing` ทุก ≤5 วิ ระหว่างพิมพ์) · status 3 นาทีคำนวณจาก `last_active` · sweep เตะคนที่ครบ 10 นาที (ถ้าทั้งคู่ครบ → ลบห้อง) · ตัวเองก็เห็นแถบเตือนก่อนโดนเตะ

### 2.4 ส่งข้อความ

```mermaid
sequenceDiagram
  participant C as Client
  participant A as POST /api/messages
  participant P as Postgres
  participant O as อีกฝั่ง
  C->>A: roomId, text
  A->>P: ตรวจสมาชิก + ห้อง active + slot ของตัวเอง
  A->>A: trim / 1-500 ตัวอักษร
  A->>P: rate limit: นับข้อความของ slot นี้ใน 5 วิ · 2 ข้อความล่าสุดซ้ำ?
  A->>A: ลิงก์ · เบอร์ (normalize ≥9 หลัก)
  alt ผิดกฎ
    A-->>C: 422 + เหตุผล
  else ผ่าน
    A->>A: คำหยาบ → ***
    A->>P: insert messages {room_id, sender: a|b, text} + last_message_at
    P-->>O: postgres_changes (RLS: เฉพาะสมาชิกห้อง)
    A-->>C: 200
  end
  Note over A: exception ใด ๆ = ไม่ส่ง (fail closed) · ไม่ log text
```

### 2.5 Icebreaker (ระบบ forecast)

```mermaid
flowchart TD
  B["กด ขอหัวข้อคุย (ใครก็ได้ในห้อง)"] --> AI{"rooms.ai_allowed?<br/>(ทั้งคู่เปิด AI)"}
  AI -- ไม่ --> MK["การ์ด mock 4 ใบตามฉาก"]
  AI -- ใช่ --> POOL{"มีคำถามต่อยอดใน pool<br/>ของหัวข้อที่เพิ่งส่ง?"}
  POOL -- "ไม่มี (รอบแรก)" --> CD1{"cooldown 30 วิ ผ่าน?"}
  CD1 -- ไม่ --> W["บอกวินาทีที่เหลือ"]
  CD1 -- ผ่าน --> GEN["เรียก OpenRouter 1 ครั้ง (timeout 15 วิ)<br/>ได้ 2 หัวข้อ + คำถามต่อยอดหัวข้อละ 5 → เก็บใน pool"]
  GEN --> R1["การ์ด 2 AI + 2 mock"]
  GEN -. "ล่ม / ช้า / โควตาหมด" .-> MK
  POOL -- มี --> R2["การ์ด 3 ใบจากคำถามต่อยอด (ไม่เรียก AI)<br/>+ ช่องที่ 4 ดูเพิ่ม"]
  R2 -->|กด ดูเพิ่ม| CD1
  R1 --> SEND["กดการ์ด → ส่งเป็นข้อความทันที<br/>(ผ่านตัวกรอง, ป้าย 💡) การ์ดหายทั้งสองฝั่ง"]
  R2 --> SEND
  MK --> SEND
  SEND --> MEM["จำว่าหัวข้อไหนถูกส่ง (ใช้เลือก pool รอบหน้า)"]
```

- การ์ดเก็บใน `rooms.icebreaker` → **ทั้งสองฝั่งเห็น** ผ่าน postgres_changes
- คำถามต่อยอดมาจาก**หัวข้อที่เพิ่งส่ง** ถ้าส่งการ์ด mock ไปหรือยังไม่เคยส่ง → ผสมจากทั้ง 2 หัวข้อ
- ส่งให้ AI: 20 ข้อความล่าสุด (ไม่มี → interest ของทั้งคู่) + ฉาก · ผลลัพธ์จาก AI ต้องผ่านตัวกรองก่อนแสดง · ตัดหัวข้อที่ซ้ำกับ `icebreaker_history`
- `ai_allowed` = ทั้งคู่ `ai_enabled` ตอนสร้างห้อง ถ้ามีคนปิด AI ระหว่างคุย มีผลกับห้องถัดไป 🟡
- เรื่องการส่งข้อความไปผู้ให้บริการภายนอก แจ้งไว้ใน Terms

### 2.6 Report / Block

```mermaid
flowchart TD
  RP["กด Report"] --> R1["POST /api/report"]
  R1 --> R2{"ยังเป็นสมาชิกห้อง?"}
  R2 -- ไม่ --> RX["403"]
  R2 -- ใช่ --> R3["insert report_snapshots<br/>id = roomId + reporterHash<br/>ON CONFLICT DO NOTHING (กดซ้ำไม่มีผล)"]
  R3 --> R4["messages = 50 ข้อความล่าสุดจาก DB<br/>reporter/reported = HMAC user id<br/>expire_at = now + 7 วัน"]
  BL["กด Block"] --> B1["POST /api/block"]
  B1 --> B2["หา user id อีกฝั่งจาก room_members (server)<br/>insert blocks (ถาวร)"]
  B2 --> B3["leave_room อัตโนมัติ"]
```

`bans.user_hash` ใช้ HMAC แบบเดียวกัน จึง ban จาก report ได้โดยไม่ต้องเก็บ user id จริงไว้ใน report

---

### 2.7 เติมเหรียญ + ซื้อของ (กลุ่ม 3)

```mermaid
sequenceDiagram
  participant C as Client
  participant A as /api
  participant S as Stripe
  participant P as Postgres
  C->>A: POST /api/topup/checkout {pack}
  A->>S: Checkout Session (test mode, metadata user+pack)
  A-->>C: url → ไปหน้าจ่ายของ Stripe
  S->>A: webhook checkout.session.completed (อาจช้า/ซ้ำ)
  A->>A: ตรวจ signature
  A->>P: credit_topup(session_id) — ref UNIQUE กันบวกซ้ำ
  P-->>C: Realtime wallets → ยอดเหรียญอัปเดต (ปิดหน้าไปก่อนก็ได้เหรียญ)
  C->>A: POST /api/shop/buy {item}
  A->>P: buy_item: lock wallet, เช็กเหรียญ/ของซ้ำ, หัก + inventory
  A-->>C: ok / เหรียญไม่พอ / มีแล้ว
```

## 3. Database (Supabase Postgres)

```sql
-- ถาวร
profiles        (id uuid PK → auth.users, alias text, avatar jsonb,
                 age_confirmed_at timestamptz, ai_enabled bool default true, created_at)
blocks          (blocker uuid, blocked uuid, created_at, PK(blocker, blocked))
recent_pairs    (user_a uuid, user_b uuid, until timestamptz)        -- 1 ชม., cron ลบ
bans            (user_hash text PK, reason text, until timestamptz)
report_snapshots(id text PK,  -- roomId:reporterHash
                 room_id uuid, reporter_hash text, reported_hash text, reason text,
                 detail text, location text, messages jsonb, created_at, expire_at)  -- cron ลบเมื่อหมดอายุ
items           (id text PK, slot text, name text, image text,      -- slot เป็น text: เพิ่มชนิดใหม่ (ชุดสำเร็จรูป, emote, เอฟเฟกต์) = insert แถว ไม่ต้อง migrate
                 price_coins int,                                      -- null = ซื้อไม่ได้
                 source text check (source in ('free','coins','quest')),  -- quest เผื่อ v1 (เควสได้หมวก)
                 location_tag text, active bool default true)          -- ของ limited ตาม location / ซ่อนของได้

-- ร้าน + เหรียญ (กลุ่ม 3)
wallets         (user_id uuid PK, balance int CHECK (balance >= 0))
coin_ledger     (id bigserial, user_id uuid, delta int, reason text,  -- topup | purchase
                 ref text UNIQUE, created_at)                          -- ref = stripe session id / purchase id
topups          (stripe_session_id text PK, user_id uuid, pack text,
                 coins int, amount_thb int, status text, created_at)
inventory       (user_id uuid, item_id text, acquired_at, PK(user_id, item_id))

-- ชั่วคราว
sessions        (user_id uuid PK, tab_id text, updated_at)
queue           (user_id uuid PK, location text, interests text[],
                 alias text, avatar jsonb, joined_at, last_seen)
rooms           (id uuid PK, location text, status text, created_at,
                 last_message_at, a_alias, a_avatar, b_alias, b_avatar,
                 ai_allowed bool,          -- false ถ้ามีคนในห้องปิด AI (ตั้งตอนสร้างห้อง)
                 icebreaker jsonb,         -- การ์ดที่แสดงอยู่ (null = ไม่มี)
                 icebreaker_pool jsonb,    -- หัวข้อ AI + คำถามต่อยอดหัวข้อละ 5 (ไม่ส่งให้ client)
                 icebreaker_at, icebreaker_history jsonb)
room_members    (room_id uuid → rooms ON DELETE CASCADE, slot char(1), user_id uuid,
                 last_seen, last_active, left_at, PK(room_id, slot))
messages        (id bigserial, room_id uuid → rooms ON DELETE CASCADE,
                 sender char(1), text text, created_at)
```

RLS (อ่านอย่างเดียว ทุกการเขียนผ่าน service role):
- `profiles`: อ่าน/เขียนได้เฉพาะแถวของตัวเอง (alias และ avatar ไปแก้ผ่าน API เพื่อผ่านตัวกรอง)
- `rooms`, `messages`: `SELECT` ได้เมื่อ `exists(room_members where room_id = … and user_id = auth.uid())`
- `room_members`: `SELECT` ได้เฉพาะแถวที่ `user_id = auth.uid()` → **ไม่มีทางเห็น user id อีกฝั่ง** (alias และ avatar ของอีกฝั่งอยู่ในคอลัมน์ของ `rooms`)
- `sessions`: เฉพาะแถวตัวเอง
- `queue`, `blocks`, `recent_pairs`, `bans`, `report_snapshots`: client อ่านไม่ได้
- `wallets`, `inventory`: อ่านได้เฉพาะของตัวเอง · `coin_ledger`, `topups`: client อ่านไม่ได้
- Realtime: เปิด publication ให้ `messages`, `rooms`, `room_members`, `sessions`, `wallets` (postgres_changes ทำตาม RLS)

Postgres functions (`SECURITY DEFINER`, ให้สิทธิ์เฉพาะ `service_role`):
| Function | หน้าที่ |
|---|---|
| `find_match(user, loc, interests)` | lock ของ loc → หาคู่ (interest ก่อน แล้วรอนานสุด) → สร้างห้อง หรือเข้าคิว |
| `move_and_match(user, target)` | lock สอง loc เรียงลำดับกัน → ออกจากคิวเดิม → `find_match` ใน target |
| `queue_counts(user)` | จำนวนคนรอต่อ loc ตัดคนที่ block/recent และ heartbeat เก่า |
| `leave_room(user, room)` | ตั้ง `left_at` ถ้าออกครบสองคน → `DELETE rooms` |
| `sweep()` | pg_cron ทุก 10 วิ: ลบคิวที่ heartbeat > 20 วิ · สมาชิกหลุด > 60 วิ หรือ `last_active` > 10 นาที ถือว่าออก · ห้องที่ออกครบ → ลบ |
| `purge()` | pg_cron ทุกชั่วโมง: ลบ `recent_pairs` และ `report_snapshots` ที่หมดอายุ |
| `buy_item(user, item)` | transaction: lock wallet → ยังไม่มีชิ้นนี้ + เหรียญพอ → หักเหรียญ + ledger + inventory |
| `credit_topup(session_id)` | insert ledger ด้วย `ref = session id` (UNIQUE) ถ้าซ้ำ = ไม่ทำอะไร → บวก balance · webhook ซ้ำ/มาช้าก็ปลอดภัย |

---

## 4. API (Next.js Route Handlers)

| Route | หน้าที่ |
|---|---|
| `POST /api/profile/init` | สร้าง profile + alias สุ่ม + ย้ายชุดจาก localStorage |
| `POST /api/profile/alias` | ตรวจความยาว 2–20 + ตัวกรอง ห้ามแก้ระหว่างแชท |
| `POST /api/profile/avatar` | ตรวจว่าเป็น item ที่มีจริง |
| `POST /api/profile/age` | ตั้ง `age_confirmed_at` |
| `POST /api/session` | แท็บใหม่ประกาศ tab_id |
| `POST /api/queue/join` | ตรวจ ban/ห้องค้าง → `find_match` |
| `GET /api/queue/counts` | `queue_counts` |
| `POST /api/queue/move` | `move_and_match` |
| `POST /api/queue/leave` | ออกจากคิว |
| `POST /api/heartbeat` | อัปเดต `last_seen` ของคิวหรือห้อง (ทุก 10 วิ) · ส่ง `typing: true` ได้ → อัปเดต `last_active` ด้วย |
| `POST /api/messages` | ตัวกรอง + rate limit + insert |
| `POST /api/room/leave` | `leave_room` |
| `POST /api/room/expire-partner` | ตรวจ `last_seen` อีกฝั่ง > 60 วิ → ถือว่าออก |
| `POST /api/block` | insert blocks + leave |
| `POST /api/report` | snapshot + HMAC |
| `POST /api/icebreaker` | `mode: open` (เปิดการ์ด: รอบแรกเรียก AI, รอบต่อไปดึงจาก pool) / `more` (ดูเพิ่ม = เรียก AI ใหม่) · cooldown เฉพาะตอนเรียก AI |
| `POST /api/icebreaker/send` | ส่งการ์ดเป็นข้อความ (ผ่านตัวกรอง) แล้วล้างการ์ด · จำหัวข้อที่ส่งไว้สำหรับรอบต่อไป |
| `POST /api/profile/ai` | เปิด/ปิด AI |
| `POST /api/topup/checkout` | สร้าง Stripe Checkout Session ของแพ็กที่เลือก (metadata: user, pack) |
| `POST /api/stripe/webhook` | ตรวจ signature → `checkout.session.completed` → `credit_topup` |
| `POST /api/shop/buy` | `buy_item` |

โค้ดใช้ร่วมกัน: `lib/filter.ts` (ใช้ทั้งแชทและ alias), `lib/config.ts` (locations, interests, mock topics ตามฉาก, ชื่อสัตว์/สี), `lib/hmac.ts`

---

## 5. หน้าเว็บ

| Route | ใช้ทำอะไร |
|---|---|
| `/` | หน้าแรก + แต่งตัว (guest ได้) |
| `/lobby` | เลือก location + interest → หาเพื่อน (หน้ารอ, ป๊อปอัปย้าย loc) |
| `/chat/[roomId]` | ห้องแชท ฉาก + avatar สองฝั่ง |
| `/settings` | alias, avatar, เปิด/ปิด AI |
| `/terms` | Terms / Privacy |
| (ทุกหน้า) | ถ้าเป็นมือถือ/แท็บเล็ต (เช็ก user agent + ความกว้างจอ) → แสดง "กรุณาใช้งานผ่านคอมพิวเตอร์" แทนเนื้อหา |
| `/shop` | ร้าน: ของแยกตามช่อง + ราคาเหรียญ + ยอดเหรียญ · ซื้อ = หักเหรียญทันที · มีแล้วขึ้น "มีแล้ว" + ปุ่มใส่ · เหรียญไม่พอ → ปุ่มไปเติม |
| `/topup` | เลือก 1 ใน 3 แพ็ก → Stripe Checkout → กลับ `/topup?success` ขึ้น "กำลังเติม..." จนยอดเหรียญอัปเดต (Realtime บน `wallets`) |

UI: Tailwind CSS + shadcn/ui + lucide-react 🟡 · desktop เท่านั้น

---

## 6. แผนเวลา

| เวลา | งาน |
|---|---|
| → 02:45 | สร้าง Supabase + Google OAuth (คุณ) · scaffold Next + schema/RLS + login + profile/alias/18+ (ผม) |
| → 04:30 | `find_match` + queue + ห้อง + messages + heartbeat → **deploy ครั้งแรกบน Workers** |
| → 05:30 | ตัวกรองครบ, ข้าม/block, หลายแท็บ, sweep, ป๊อปอัปย้าย loc, แต่งตัวพื้นฐาน |
| → 07:00 | report, icebreaker, ห้องเงียบ, ใส่ asset ฉาก |
| → 09:00 | ทดสอบบน production 2 เครื่อง + edge case, แก้บั๊ก |
| → 10:00 | freeze |
