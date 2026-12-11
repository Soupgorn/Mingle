# mingle · แผน Sprint สำหรับทีม 2 คน

เสาร์ 12 ธันวาคม 2026 เวลาไทย · เป้าหมาย 10:00 น. ส่งลิงก์ `*.workers.dev` ที่ใช้ได้และลิงก์ repo

ใช้ [Design v0.4](design-v0.4.md) เป็นข้อกำหนดของงานในแผนนี้ และใช้ [Agile workflow](agile-workflow.md) สำหรับขั้นตอนจาก pull ถึง PR

## เปิด Sprint 1 และ 2 พร้อมกัน

- **A · Server/Data** ถือ migration, RLS, RPC, Route Handlers และ server logic
- **B · Web/UI** ถือ Next.js/OpenNext scaffold, หน้าจอ, การรับ Realtime ฝั่งเบราว์เซอร์ และไฟล์ UI mock
- ก่อนแยกงานใช้ 10 นาทีตกลงรูปแบบ profile, `waiting` / `matched`, room slot `a` / `b`, payload ข้อความ และ error ที่ UI ต้องแสดง ให้ A เป็นเจ้าของการเปลี่ยน API contract และให้ B ใช้ตัวอย่าง payload ทำ mock ระหว่างรอ
- ผู้ดูแลบัญชีเริ่มตั้งค่า Supabase สิงคโปร์, Google OAuth และ Cloudflare Workers ควบคู่กับงานโค้ด และแจ้งเมื่อใช้ทดสอบได้ ให้เจ้าของบัญชีจัดการ credentials ตาม [Design v0.4 §0](design-v0.4.md#0-decisions)

ไฟล์ในตารางเป็นขอบเขตที่เสนอให้ยืนยันตอนเปิด task แต่ละคนรับทีละหนึ่ง task ทั้งสอง Sprint เปิดพร้อมกันและรอเฉพาะงานที่ระบุในคอลัมน์ «รอ» เวลาต่อแถวเป็น timebox เมื่อหมดเวลาให้รายงานสถานะและแบ่งงานที่เหลือ

| ช่วง | A · Server/Data | B · Web/UI |
| --- | --- | --- |
| หลังตกลง contract | เปิด **S1-A1** ทำ Supabase/profile | เปิด **S2-B0** ร่าง Terms และรายการตรวจเดโม |
| เมื่อจบงานแรกของตัวเอง | ต่อ S1-A2 → A3 → A4 ส่วนเวลาใดที่รอ scaffold ให้ลงรายละเอียดเกณฑ์ตรวจ block/report ของ S2-A1 | ต่อ S1-B1 → B2 → B3 ใช้ mock ระหว่างรอ API |
| เมื่อ dependency ของแต่ละ task พร้อม | รับ S2-A1 → A2 → A3 | รับ S2-B1 → B2 และจับคู่ตรวจ core flow กับ A เมื่อ API พร้อม |

ถ้าจุดเชื่อม core flow ติด ให้ทั้งคู่ช่วยกันตรวจจนหาสาเหตุได้ แล้วกลับไปรับงานตาม lane ของตัวเอง เลี่ยงเริ่มการ์ดเพิ่มระหว่างที่ยังปิดการ์ดเดิมไม่ได้

## Sprint 1 · เส้นทางเดโมหลัก

**Sprint goal** ผู้ใช้สองคนล็อกอิน Google ยืนยัน 18+ เลือกฉากเดียวกัน จับคู่ ส่งข้อความสองทาง และเห็นผลเมื่ออีกฝ่ายออก

| ID | คน / นาที | Branch | ไฟล์ที่ถือ | รอ | Acceptance |
| --- | --- | --- | --- | --- | --- |
| S1-A1 | A / 30 | `codex/s1-supabase` | `supabase/config.toml`, `supabase/migrations/*_profile*.sql` | contract | สร้าง schema โปรไฟล์และ RLS ผู้ใช้เห็นได้เฉพาะข้อมูลที่อนุญาต |
| S1-B1 | B / 30 | `codex/s1-scaffold` | package/lockfile, config ของ Next/OpenNext/Wrangler, `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/globals.css` | contract | แอปรันในเครื่องและ build สำหรับ Workers ได้ หน้าแรกเปิดจากเดสก์ท็อปได้ |
| S1-A2 | A / 25 | `codex/s1-profile-api` | `src/app/api/profile/`, `src/lib/server/auth.ts` | A1, B1 | session ที่ยืนยันแล้วสร้าง alias/profile และบันทึก 18+ ได้ ผู้ที่ยังไม่ยืนยันเข้าคิวไม่ได้เมื่อ A3 เชื่อม |
| S1-B2 | B / 35 | `codex/s1-entry-lobby` | `src/app/auth/`, `src/app/lobby/`, `src/components/entry/` | B1, contract | Google callback พากลับเข้าแอปได้ หน้า 18+ และ lobby แสดงสถานะรอ/จับคู่ได้ด้วย mock ก่อนเชื่อม A2/A3 |
| S1-A3 | A / 40 | `codex/s1-match-room` | `supabase/migrations/*_match*.sql`, `src/app/api/queue/`, `src/app/api/room/leave/` | A2 | จับคู่ในฉากเดียวกันแบบ atomic ตามลำดับความสนใจ ยกเลิกคิวหรือออกจากห้องได้ |
| S1-B3 | B / 35 | `codex/s1-chat-ui` | `src/app/chat/`, `src/components/chat/` | B2, contract | ห้องแสดง avatar/alias และรับข้อความใหม่ได้ เปลี่ยนหน้าจอเมื่ออีกฝ่ายออก เชื่อม API จริงเมื่อ A3/A4 พร้อม |
| S1-A4 | A / 35 | `codex/s1-messages` | `supabase/migrations/*_messages*.sql`, `src/app/api/messages/`, `src/app/api/heartbeat/`, `src/lib/filter.ts` | A3 | สมาชิกห้องส่งข้อความได้ทั้งสองทาง ผู้ใช้นอกห้องอ่านหรือส่งไม่ได้ กรองข้อความฝั่ง server และไม่ log เนื้อหา |

**04:30 น. · Checkpoint สำหรับ first deploy** ตาม Design v0.4 จุดนี้เสี่ยงหลุดเพราะเวลาเริ่มจริง ให้ประเมินจากหลักฐาน ถ้า demo gate หรือสิทธิ์ deploy ยังไม่พร้อม ให้บันทึก blocker และทำ core flow ต่อ ตั้งเป้าทบทวนผล Sprint 1 ราว 06:30 น. ตาม timebox ของงานและเวลาเริ่มจริง

**Demo gate** ใช้สอง browser session ทำ flow ตั้งแต่ Google login ถึงออกจากห้อง ตรวจว่าข้อความขึ้นทั้งสองฝั่ง อีกฝ่ายเห็นว่า peer ออก และอ่านห้องจากบัญชีที่ไม่ได้เป็นสมาชิกไม่ได้ ใช้ staging/เครื่อง local ได้ระหว่างรอสิทธิ์ deploy

## Sprint 2 · ความปลอดภัยและความพร้อมเดโม

**Sprint goal** เดโม core flow ซ้ำได้ พร้อม block/report, สถานะหลุดและห้องเงียบ และทางเลือก icebreaker ที่ใช้ได้เมื่อ AI ไม่พร้อม

| ID | คน / นาที | Branch | ไฟล์ที่ถือ | รอ | Acceptance |
| --- | --- | --- | --- | --- | --- |
| S2-B0 | B / 15 | `codex/s2-demo-prep` | `docs/terms-draft.md`, `docs/demo-checklist.md` | Design v0.4 | มีร่าง Terms ให้เจ้าของตรวจ และ checklist สำหรับเดโมด้วยสองบัญชี |
| S2-A1 | A / 35 | `codex/s2-block-report` | `supabase/migrations/*_moderation*.sql`, `src/app/api/block/`, `src/app/api/report/`, `src/lib/hmac.ts` | S1-A3, S1-A4 | Block กันการจับซ้ำ ระบบเก็บ report กับข้อความล่าสุดสูงสุด 50 ข้อความตามข้อกำหนดและลบได้เมื่อครบ 7 วัน |
| S2-B1 | B / 35 | `codex/s2-safety-ui` | `src/components/chat/`, `src/app/terms/` | S1-B3, S2-B0, contract ของ S2-A1 | UI แจ้งสถานะหลุด/ออกจากห้องและเปิด block/report ได้ มีหน้า Terms จากร่างที่เจ้าของตรวจแล้ว |
| S2-A2 | A / 30 | `codex/s2-room-cleanup` | `supabase/migrations/*_cleanup*.sql`, `src/app/api/room/expire-partner/` | S1-A3, S1-A4 | หลุดเกิน 60 วินาทีถือว่าออก แสดง idle หลัง 3 นาที เตะหลัง 10 นาที และปิดห้องเมื่อไม่มีคนเหลือ |
| S2-B2 | B / 30 | `codex/s2-icebreaker-ui` | `src/components/icebreaker/`, `src/components/chat/`, `public/scenes/` | S1-B3, contract ของ S2-A3 | แสดงและส่งการ์ดด้วย mock ระหว่างทำ UI แล้วทวนว่าส่งเข้าห้องได้ทั้งสองฝั่งเมื่อ API พร้อม ใช้ฉาก placeholder ได้ระหว่างรอ asset |
| S2-A3 | A / 30 | `codex/s2-icebreaker-api` | `src/app/api/icebreaker/`, `src/lib/server/icebreaker/` | S1-A4 | mock ทำงานได้เมื่อ AI ถูกปิดหรือผิดพลาด AI มี timeout 15 วินาทีและ cooldown 30 วินาที หากเวลาไม่พอให้คง mock |

- **07:00 น. · ตัด scope** ถ้า core flow และงานความปลอดภัยยังไม่ผ่าน ให้เลื่อน shop/Stripe, งานแต่งฉาก และ AI จริง เก็บทางเลือก mock ไว้ ถ้าเหลือเวลาจึงพิจารณา Stripe test mode ตาม Design v0.4 โดยต้องมีเวลาเช็ก webhook ซ้ำและยอดเหรียญก่อน freeze
- **08:05 น. · รับเฉพาะงานแก้** ใช้เวลาที่เหลือแก้ blocker และตรวจผลเดโม
- **09:00 น. · ตรวจบน URL ส่งงาน** ใช้เดสก์ท็อปสองเครื่องทดสอบ core flow, block/report, หลุดแล้วกลับเข้า และ icebreaker mock จดผลจริงและ URL ที่ผ่าน ตรวจ Google OAuth กับบัญชีที่จะใช้เดโม
- **10:00 น. · Freeze** ส่ง URL กับ repo และระบุสิ่งที่ผ่านการตรวจ การ deploy ใช้สิทธิ์และ approval ของเจ้าของโปรเจกต์

## Sprint 3 · เปิดเดโมจากระบบจริง

**เป้าหมาย** เตรียม Supabase และแอปสำหรับเดโม ส่วน Cloudflare deployment พักไว้ตามคำขอปัจจุบัน

**จุดเริ่มต้น** เริ่มจากโค้ดบน `codex/mingle-sprints` ซึ่งรวมทั้งสอง Sprint แล้ว โปรเจกต์ Supabase Mingle เชื่อมต่อได้และ migrations ทั้ง 9 รายการถูกใช้แล้ว มีตาราง 11 ตารางเปิด RLS และยังไม่มีข้อมูลในตาราง ผลการใช้ Google OAuth สองบัญชียังรอยืนยัน

| ID | เจ้าของ / นาที | Branch | รอ | งานและเกณฑ์รับ |
| --- | --- | --- | --- | --- |
| S3-A1 | A + เจ้าของบัญชี / 30 | `codex/s3-release-setup` | สิทธิ์ Supabase, Google | ยืนยันว่า URL กับคีย์มาจาก Supabase โปรเจกต์เดโมเดียวกัน ตรวจสถานะ migrations ก่อนใช้รายการที่ยังขาด เปิด Google provider และกำหนด callback ให้ตรงกับ URL เดโม เจ้าของตั้ง `HMAC_SECRET` และคีย์ฝั่งเซิร์ฟเวอร์ในสภาพแวดล้อมเดโม บันทึกสถานะการตั้งค่าโดยไม่ใส่ค่าคีย์ใน repo · **PARTIAL** Supabase Mingle active, migrations 9/9 applied, ตารางทั้ง 11 เปิด RLS คงเหลือยืนยัน Google OAuth provider/callback |
| S3-B1 | B + เจ้าของโครงการ / 25 | `codex/s3-terms` | เจ้าของส่งข้อความที่ตรวจแล้ว | นำข้อความที่อนุมัติขึ้น `/terms` ให้ตรงกับฟีเจอร์ที่เปิดจริง โดยเฉพาะข้อความชั่วคราว ระยะเก็บรายงาน และการส่งข้อมูลเพื่อสร้างคำถาม AI · **รอเจ้าของตรวจร่าง Terms** |
| S3-B2 | B / 30 | `codex/s3-scenes` | ไฟล์ฉากจากทีมออกแบบ ถ้ามี | ใช้ภาพฉากจริงเท่าที่มีและจัดให้ลิงก์จากล็อบบี้ไปห้องแชตเห็นฉากเดียวกัน คงฉาก placeholder สำหรับฉากที่ยังไม่มีไฟล์ · **พร้อมใช้ placeholder** ยังไม่มีไฟล์ภาพใน repo |
| S3-A2 | A + เจ้าของบัญชี / 30 | ใช้ commit เดโมที่ตรวจ review แล้ว | S3-A1, S3-B1 และอนุมัติ deploy | เจ้าของอนุมัติการเผยแพร่ก่อนขึ้น Workers บันทึก URL และ commit ที่เผยแพร่ พร้อมระบุรายการที่ตรวจจริงและรายการที่ยังรอ · **SKIP FOR NOW** Cloudflare ยังไม่พร้อมตามคำขอ |

A เตรียม schema บน Supabase เสร็จแล้ว งาน Terms รอเจ้าของตรวจ งานฉากใช้ placeholder ต่อไป ส่วน Cloudflare deployment ถูกพักไว้จนกว่าจะพร้อม

**การตรวจเดโม** พัก tester agent และการทดสอบเดโมอัตโนมัติตาม [กติกาเอเจนต์](../.agents/AGENTS.md) หากเจ้าของขอให้ตรวจ ให้ใช้ [เช็กลิสต์สองบัญชี](demo-checklist.md) กับ URL ที่จะส่งงานและลงผลจากการใช้งานจริง เก็บสถานะเดโมและแท็ก `demo-safe-N` ตามหลักฐานล่าสุด

**งานเสริมเมื่อเดโมหลักพร้อม** ดูขอบเขตร้านค้า เหรียญ และ Stripe test mode ใน Sprint 4

## Sprint 4 · ร้านค้า เหรียญ และของแต่งตัว

**เป้าหมาย** ให้ผู้ใช้ที่ล็อกอินเห็นยอดเหรียญ ซื้อและใส่ของแต่งตัวได้ เตรียมเติมเหรียญผ่าน Stripe test mode ตาม [Design v0.4](design-v0.4.md#27-coin-top-up--purchase-group-3)

**จุดเริ่มต้น** เริ่มจาก `codex/mingle-sprints` ซึ่งมีโค้ด Sprint 1–3 และเพิ่ม Sprint 4 ใน branch นี้ ฝั่ง A และ B ตกลงรหัสสินค้า ราคา รูปแบบยอดเหรียญ และผลลัพธ์การซื้อก่อนแยกงาน ฝั่ง B เริ่มจากข้อมูลจำลองได้

| ID | คน / นาที | Branch | ไฟล์ที่ถือ | รอ | เกณฑ์รับ |
| --- | --- | --- | --- | --- | --- |
| S4-A1 | A / 35 | `codex/s4-wallet-schema` | migration สำหรับ catalog, wallet, ledger, inventory, topup | สัญญาข้อมูล | ผู้ใช้เห็นเฉพาะยอดและของของตน การซื้อหักยอดและเพิ่มของในธุรกรรมเดียว ยอดไม่ติดลบและซื้อของเดิมซ้ำไม่ได้ · **DONE** migration สองรายการถูกใช้กับ Supabase Mingle; ตารางใหม่เปิด RLS |
| S4-B1 | B / 30 | `codex/s4-shop-ui` | `src/app/shop/`, `src/components/shop/` | สัญญาข้อมูล | หน้าร้านแสดงราคา ยอดเหรียญ สินค้าที่มีแล้ว และข้อความเมื่อเหรียญไม่พอ เริ่มด้วยข้อมูลจำลอง แล้วเชื่อม S4-A2 · **DONE LOCALLY** |
| S4-A2 | A / 30 | `codex/s4-shop-api` | `src/app/api/shop/`, API โปรไฟล์สำหรับใส่ของ | S4-A1 | API ใช้ตัวตนจาก session และราคาจาก catalog ฝั่งเซิร์ฟเวอร์ ใส่ได้เฉพาะของฟรีหรือของที่เป็นเจ้าของ และยังรองรับอวาตาร์เดิม · **DONE LOCALLY** |
| S4-A3 | A / 40 | `codex/s4-stripe-backend` | `src/app/api/topup/`, `src/app/api/stripe/` | S4-A1 และเจ้าของตั้งค่า Stripe test mode | สร้าง Checkout จากแพ็กที่กำหนดฝั่งเซิร์ฟเวอร์ ตรวจลายเซ็นและสถานะการชำระเงินก่อนเพิ่มยอด การส่ง webhook ซ้ำเพิ่มยอดเพียงครั้งเดียว · **CODE AND DB DONE; LIVE CHECKOUT PENDING STRIPE KEYS** |
| S4-B2 | B / 25 | `codex/s4-topup-ui` | `src/app/topup/` | สัญญาข้อมูลจาก S4-A3 | แสดงแพ็ก ฿35 / 100, ฿99 / 330 และ ฿199 / 700 เหรียญ หลังกลับจาก Checkout ให้แสดงว่ารอยืนยันจนกว่ายอดจากเซิร์ฟเวอร์จะอัปเดต · **DONE LOCALLY** status endpoint ยืนยันแล้ว UI อัปเดตยอดและแจ้ง timeout พร้อมปุ่มลองใหม่ |

**ลำดับส่งงาน** งานในเครื่องเริ่มได้ระหว่างรอ Sprint 3 ก่อนเพิ่ม migration บน Supabase ให้เทียบประวัติที่บันทึกผ่าน MCP กับไฟล์ใน repo เพราะเลขเวอร์ชันต่างกัน · **DONE:** ตรวจพบ 9 migrations เดิมและไม่มีตารางร้านค้า จากนั้นใช้ migrations `shop_wallet` และ `stripe_topup` แล้ว; ขณะนี้มี 11 migrations และตารางใหม่ทั้ง 5 เปิด RLS. ก่อนเปิดเติมเหรียญ ให้เจ้าของตั้ง `STRIPE_SECRET_KEY` และ `STRIPE_WEBHOOK_SECRET` สำหรับ test mode พร้อมตั้ง webhook ปลายทาง `/api/stripe/webhook` และยืนยัน Google OAuth กับ Terms ที่ครอบคลุมเหรียญ งาน Cloudflare ยังพักอยู่ตามคำขอ

**OpenRouter** ตั้งค่า `OPENROUTER_MODEL` เป็น `nvidia/nemotron-3.5-lightning:free` ผ่าน environment และใช้ค่านี้เป็นค่าเริ่มต้น. เนื่องจาก endpoint ฟรีระบุไม่ให้ส่งข้อมูลส่วนตัวหรือข้อมูลลับ ระบบจึงส่งเฉพาะฉากทั่วไป ไม่ส่งข้อความแชตหรือความสนใจของผู้ใช้ไปกับ prompt

พัก tester agent และการทดสอบเดโมอัตโนมัติตามเดิม ผลการซื้อและการเติมเหรียญจริงให้บันทึกเมื่อเจ้าของขอให้ตรวจ แชตกลุ่มและเควสใน wireframe รอการยืนยันขอบเขต

## Sprint 5 · เควสประจำวัน

**สถานะ** แผนเสนอสำหรับ Sprint ถัดไป ใช้ `codex/mingle-sprints` เป็นฐาน

**เป้าหมาย** ผู้ใช้เห็นเควสและความคืบหน้าในล็อบบี้ รับรางวัลเมื่อทำสำเร็จ และเห็นยอดเหรียญใหม่ในร้านค้า

**ขอบเขตที่เสนอ** เริ่มจากเควสเดียว: สนทนาในห้องจับคู่จนทั้งสองฝ่ายส่งข้อความอย่างน้อยคนละหนึ่งข้อความ รับ 300 เหรียญตามตัวอย่างใน wireframe หนึ่งครั้งต่อบัญชีต่อวันตามเวลาไทย ให้ยืนยันเงื่อนไขและจำนวนเหรียญก่อนลงมือ เพราะมีผลต่อราคาสินค้าและแพ็กเติมเหรียญ

| ID | คน / นาที | Branch | รอ | งานและเกณฑ์รับ |
| --- | --- | --- | --- | --- |
| S5-A1 | A / 40 | `codex/s5-quest-data` | ตกลงกติกาเควส | บันทึกความคืบหน้าจากข้อความที่เซิร์ฟเวอร์รับจริง ใช้เฉพาะข้อความปกติจากสมาชิกห้อง นับข้อความของทั้งคู่ภายในวันเดียวกัน ผู้ใช้เห็นเฉพาะความคืบหน้าของตน |
| S5-A2 | A / 35 | `codex/s5-quest-api` | S5-A1 | เปิด API อ่านสถานะและรับรางวัล ใช้บัญชีจาก session และวันจากเซิร์ฟเวอร์ เพิ่มยอดและบันทึก ledger ในธุรกรรมเดียว กดซ้ำหรือกดพร้อมกันได้รางวัลครั้งเดียว |
| S5-B1 | B / 35 | `codex/s5-quest-ui` | สัญญาข้อมูลจาก A | เพิ่มแถบเควสในล็อบบี้และหน้าเควส แสดงสถานะยังไม่สำเร็จ พร้อมรับ และรับแล้ว หลังรับแสดงยอดใหม่พร้อมลิงก์ไปร้านค้า เริ่มจากข้อมูลจำลองระหว่างรอ API |

**เกณฑ์รับรวม** บัญชีใหม่เห็นเควสประจำวัน ข้อความจากฝ่ายเดียวไม่ทำให้เควสสำเร็จ เมื่อทั้งคู่ส่งข้อความแล้วแต่ละบัญชีรับรางวัลของตนได้ ยอดในร้านตรงกับยอดหลังรับรางวัล และวันถัดไปเริ่มความคืบหน้าใหม่

แชตกลุ่มอยู่ในรายการงานถัดไป เพราะต้องวางกติกาการจับคู่และการออกจากห้องสำหรับ 2–5 คน เควสใช้กระเป๋าเหรียญเดิมและเริ่มได้ระหว่างรอ Stripe test mode พัก Cloudflare และ tester agent ตามเดิม

## จาก pull ถึง draft PR

1. ทั้งสองคนใช้ `git switch master && git pull --ff-only origin master` จาก working tree ที่สะอาด เลือก task ที่ dependency พร้อม แล้วเปิด branch ตามตารางและแยก worktree
2. ก่อนเปิด PR ให้ตรวจ acceptance และแนบวิธีรันกับผลจริงใน PR จากนั้น commit เฉพาะไฟล์ที่ task ถือ ใช้ `git push -u origin HEAD` แล้วเปิด `gh pr create --draft --base master`
3. ให้อีกคน review คนประสานงานรวมทีละ PR ตาม dependency หลังรวมให้ดึง `master` และบันทึกสถานะ demo gate ตามหลักฐานจริง ขั้นตอนตรวจเดโมใช้กติกาใน `AGENTS.md`
