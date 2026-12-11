# Agile workflow สำหรับทีม 2 คน: จาก pull ถึง PR

คู่มือนี้กำหนดวิธีแบ่งงาน QWScope ให้สองคนทำพร้อมกันได้ โดยแต่ละ task มีเจ้าของ ไฟล์ และเกณฑ์รับงานชัดเจน งานจะเริ่มจาก `master` และจบที่ draft PR ซึ่งตรวจทานได้

## ก่อนเริ่มงาน: ยืนยันเอกสารที่เป็นแหล่งจริง

เอกสารอ้างอิงฉบับเต็มคือ [QWScope Design v0.4](design-v0.4.md) ซึ่งระบุ Next.js/OpenNext บน Cloudflare Workers + Supabase แต่ `docs/spec.md` ปัจจุบันยังระบุ Firebase + Vite

ผู้ประสานงาน (orchestrator) ต้องยืนยันแหล่งความต้องการและทำให้ task board สอดคล้องกับเอกสารที่เลือกบน `master` ก่อนมอบหมายงานพัฒนา ห้ามให้แต่ละคนเลือก stack เอง หากยังไม่ตรงกัน ให้หยุดเฉพาะ implementation task และบันทึก decision ที่ต้องการไว้ใน board/log ส่วนคู่มือ workflow และงานเอกสารยังทำต่อได้

## เส้นทางงาน

```mermaid
flowchart LR
  A[Pull master] --> B[เลือก READY task]
  B --> C[ยืนยัน acceptance + ไฟล์]
  C --> D[ตกลง contract ร่วมกัน]
  D --> E[แยก branch/worktree]
  E --> F[ทำงานขนาน]
  F --> G[ตรวจ acceptance]
  G --> H[rebase + push]
  H --> I[เปิด draft PR]
  I --> J[review และแก้]
  J --> K[merge ทีละ PR + ทดสอบ demo]
```

## 1. Pull และตรวจ working tree

เริ่มจาก checkout `master` และดึงการเปลี่ยนแปลงล่าสุดแบบ fast-forward:

```sh
git switch master
git pull --ff-only origin master
git status --short --branch
```

เริ่มได้เมื่อ working tree สะอาด ถ้ามีการแก้ไขที่ยังไม่ commit ให้เจ้าของงานจัดการก่อน อย่าใช้ `reset --hard` หรือทิ้งไฟล์เพื่อให้เริ่มงานได้เร็วขึ้น

## 2. เลือก task ที่พร้อม

เลือกแถว `READY` จาก `.agents/state/board.md` แล้วตรวจ task contract ก่อนเริ่ม โดย contract ต้องบอก:

- เป้าหมายหนึ่งประโยค และ acceptance ที่ตรวจได้
- ไฟล์ที่แก้ได้ (`Files allowed`) ซึ่งต้องไม่ซ้ำกับ task ที่กำลังทำพร้อมกัน
- dependency ที่เสร็จแล้ว และ branch ที่ใช้
- หลักฐานที่ต้องแนบใน report

งานหนึ่งชิ้นควรใช้เวลา 15–45 นาทีตามกติกา repo หาก scope ใหญ่กว่านี้ ให้แยก task ก่อนเริ่ม ผู้ประสานงานเป็นคนเปลี่ยนสถานะ board/log; ผู้ทำงานไม่แก้ `.agents/state/`

ตัวอย่าง contract:

```markdown
TASK T4 | role: builder | timebox: 45 min
Goal: ผู้ใช้เข้าคิวใน location ที่เลือกและได้รับผล matched หรือ waiting
Acceptance:
- [ ] RPC จับคู่ได้ไม่เกินหนึ่งครั้งต่อผู้ใช้
- [ ] กรณีคิวว่างตอบ waiting และยกเลิกคิวได้
Branch: codex/T4-queue
Files allowed: supabase/migrations/..., src/app/api/queue/...
Depends on: T1 (done)
Do not: edit lobby UI, secrets, deploy
```

ให้ยึดชื่อไฟล์จริงหลัง scaffold แล้ว และระบุไฟล์ให้แคบที่สุด

## 3. ตกลง contract ร่วมก่อนแยกทำ

ใช้ sync สั้น ๆ ก่อนเริ่มงานขนาน เพื่อปิดจุดเชื่อมระหว่างสองฝั่ง:

1. ระบุ user flow และ acceptance ที่ผู้ใช้จะเห็น
2. ตกลง schema, API input/output, error states และ event/realtime ที่ทั้งสองฝั่งใช้ร่วมกัน
3. ระบุเจ้าของไฟล์ของแต่ละ task รวมถึงไฟล์ร่วม เช่น types, config, package manifest และ migration
4. ระบุ dependency และลำดับ merge ที่ต้องการ

สำหรับ v0.4 ให้ตกลงเรื่อง session/profile, คิวและผล matched/waiting, room slot `a`/`b`, สิทธิ์อ่านผ่าน RLS, API ที่เขียนผ่าน Route Handler และสถานะ realtime ก่อนแบ่งงาน UI กับ server งานเปลี่ยน contract ร่วมให้ทำเป็น task แรกหรือมอบเจ้าของคนเดียว แล้วค่อยเปิด task ที่พึ่งพามัน

## 4. แบ่งงานสองคนโดยไม่ชนไฟล์

ใช้การแบ่งตามขอบเขตรับผิดชอบ ไม่ใช่แบ่งงานเดียวกันคนละครึ่ง:

| ผู้รับผิดชอบ | ขอบเขตหลัก | ตัวอย่างงาน |
| --- | --- | --- |
| คน A — server/data | Supabase migrations, RLS, Postgres RPC, server-only library, Route Handlers, filter, HMAC และ cleanup | คิว/จับคู่, ห้องและข้อความ, report/block |
| คน B — client/product | Next.js pages และ components, browser auth, lobby/chat UI, Supabase Realtime subscriptions, loading/error/empty states | login/18+, lobby, chat, settings, deck UI |

ตัวอย่างนี้เป็นแนวแบ่งงานเท่านั้น ทุก task ต้องระบุ `Files allowed` จากโครงสร้างจริง ห้ามทั้งสองคนแก้ไฟล์เดียวกันพร้อมกัน ถ้าต้องแก้ไฟล์ร่วม ให้เลือกเจ้าของหนึ่งคน หรือทำ contract task ให้เสร็จก่อนแล้ว merge ก่อนเริ่ม task ที่เหลือ

### Branch และ worktree

แต่ละ task ใช้ branch ของตัวเอง และเมื่อทำงานพร้อมกันให้ใช้ worktree แยกกัน ตัวอย่าง task `T4`:

```sh
git fetch origin
mkdir -p ~/.codex/worktrees/T4
git worktree add -b codex/T4-queue \
  ~/.codex/worktrees/T4/ywc21-hackathon-hel origin/master
cd ~/.codex/worktrees/T4/ywc21-hackathon-hel
```

อีกคนใช้ directory และ branch คนละชื่อ เช่น `T5` กับ `codex/T5-chat-ui` อย่า checkout branch เดียวกันในสอง worktree อย่าส่ง commit ของ task ไป `master` โดยตรง

## 5. ทำงานและตรวจ acceptance

ทำเฉพาะไฟล์ที่ระบุใน task เมื่อพบว่าต้องแก้ไฟล์นอกขอบเขต ให้แจ้ง orchestrator เพื่อปรับ contract ก่อน อย่าเพิ่ม dependency หรือ deploy เองถ้า task ไม่ได้ระบุและอนุมัติไว้

ก่อน commit ให้รัน acceptance checks ที่ task กำหนดจริง ตรวจ diff และเก็บ output สำหรับ report:

```sh
git status --short
git diff --check
git diff --stat
```

แนบ command และผลล่าสุดในรูปแบบ `.agents/contracts/report.md` หากไม่ผ่านให้รายงาน FAIL หรือ BLOCKED พร้อม acceptance ที่ยังไม่ผ่าน; ห้ามระบุ PASS โดยไม่มีหลักฐาน

## 6. Commit, อัปเดต branch และ push

ใช้ commit ที่อธิบายงาน และตรวจว่ามีเฉพาะไฟล์ของ task:

```sh
git add <files-allowed>
git commit -m "feat: <short task outcome>"
git fetch origin
git rebase origin/master
git push -u origin codex/T4-queue
```

ถ้า rebase มี conflict ให้เจ้าของ branch แก้และรัน acceptance ซ้ำ ถ้า conflict แตะขอบเขตของอีก task ให้หยุดประสานกับเจ้าของไฟล์ก่อน ห้าม force-push shared branch

## 7. เปิด draft PR

เปิด PR จาก branch task ไป `master` เป็น draft โดยค่าเริ่มต้น:

```sh
gh pr create --draft \
  --base master \
  --head codex/T4-queue \
  --title "feat: add queue matching" \
  --body-file /path/to/pr-body.md
```

ใน PR ระบุ:

- **ทำอะไร:** สรุป outcome และขอบเขต
- **Acceptance:** แต่ละข้อผ่านหรือยัง พร้อมอ้างหลักฐาน
- **Checks:** คำสั่งที่รันและผลที่ได้
- **Review focus:** contract, security หรือ edge case ที่อยากให้ตรวจ
- **Known gaps:** สิ่งที่ยังไม่ทำ หรือ dependency ที่ต้องรอ

ตั้ง reviewer/ผู้รับช่วงตามข้อตกลงของทีม และคงเป็น draft จน acceptance ผ่านและพร้อมให้ตรวจ

## 8. Review และรวมงานตามลำดับ

ผู้ตรวจอ่าน diff และรายงานเฉพาะ MUST FIX ตาม `.agents/agents/reviewer.md` เจ้าของ PR แก้ประเด็นและส่งหลักฐานใหม่ จากนั้น orchestrator รวม PR ทีละรายการบน `master` แล้วให้ tester รัน demo path หรือ acceptance checks จริงตาม `.agents/agents/tester.md`

เมื่อมี task สองอันพร้อมกัน ให้ merge task ที่เป็น contract/dependency ก่อน แล้ว rebase task ถัดไปกับ `origin/master` ก่อน merge อีกครั้ง หลัง merge ให้อัปเดต board/log บน `master`; ผู้ทำงานไม่แก้ state files บน task branch

ถ้า tester ผ่าน จึงอัปเดต last-good build และ tag `demo-safe-N` ตามกติกา repo หากไม่ผ่าน ให้ทำ fix round หนึ่งครั้งแล้วทดสอบซ้ำ; ถ้ายังไม่ผ่านให้ orchestrator วางแผนใหม่ การ deploy ต้องมี approval ตามกติกา devops

## จังหวะประสานงานของสองคน

- เริ่มวัน/รอบด้วยการยืนยัน task, dependency, contract และไฟล์ที่แต่ละคนถือ
- ระหว่างทำงาน แจ้งทันทีเมื่อ contract เปลี่ยนหรือต้องแตะไฟล์ที่มีเจ้าของแล้ว
- ก่อนเปิด PR ให้คนทำงานส่ง acceptance evidence ให้อีกคนอ่านอย่างรวดเร็ว
- รวม PR ทีละอันเสมอ คนหนึ่งทำหน้าที่ integration lead สำหรับรอบนั้น และอีกคนทำงานต่อได้เฉพาะ task ที่ไม่ชนไฟล์หรือ dependency
- สลับ integration lead ในรอบถัดไปได้ แต่ต้องมีเจ้าของการ merge เพียงคนเดียวในแต่ละช่วง
