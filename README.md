# mingle

เว็บเดสก์ท็อปสำหรับจับคู่สนทนาตัวต่อตัวตามฉากและความสนใจ ใช้ Next.js, Supabase และ OpenNext บน Cloudflare Workers

## รันบนเครื่อง

ใช้ Node.js 24 และ npm จากโฟลเดอร์โปรเจกต์

```powershell
npm.cmd ci
npm.cmd run dev
```

เปิด [http://localhost:3000](http://localhost:3000)

ถ้ายังไม่มี URL และ publishable key ของ Supabase หน้าแรกจะเปิดล็อบบี้และห้องตัวอย่างได้ โหมดนี้ใช้ข้อมูลจำลองในเบราว์เซอร์

## เชื่อม Supabase และ Google

1. ใช้โปรเจกต์ Supabase สำหรับพัฒนาหรือ Supabase CLI กับ Docker ในเครื่อง แล้วใช้ migrations ใน `supabase/migrations/`
2. คัดลอก `.env.example` เป็น `.env.local` แล้วใส่ URL, publishable key และ service role key ของ Supabase สภาพแวดล้อมเดียวกัน ตั้ง `HMAC_SECRET` ในฝั่งเซิร์ฟเวอร์
3. เปิด Google provider ใน Supabase ด้วย OAuth client ของโปรเจกต์ เพิ่ม callback ของ Supabase ใน Google และเพิ่ม `http://localhost:3000/auth/callback` ในรายการ Redirect URLs ของ Supabase
4. เริ่ม Next.js ใหม่เมื่อแก้ค่า environment ใช้ Google คนละบัญชีในสอง browser sessions สำหรับทดสอบจับคู่

การเข้าคิวและการรายงานต้องใช้ `HMAC_SECRET` ให้เจ้าของโครงการตั้งค่านี้ก่อนเริ่ม [ตรวจเดโม](docs/demo-checklist.md) และตรวจ [ร่าง Terms](docs/terms-draft.md) ก่อนเผยแพร่

`OPENROUTER_API_KEY` ใช้เมื่อเปิดการ์ด AI ระบบใช้การ์ดสำรองได้โดยไม่ต้องตั้งค่านี้ เก็บ service role key, HMAC secret และ AI key ในตัวแปรฝั่งเซิร์ฟเวอร์

## ตรวจและ build

```powershell
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd run build:worker
```

`npm.cmd run preview` ใช้ทดสอบ Workers ในเครื่องหลัง build ใช้ [แผน Sprint](docs/sprint-plan.md) และ [Design v0.4](docs/design-v0.4.md) ตรวจขอบเขตงาน
