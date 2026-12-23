# Todolist-Gadget

อ่าน `PRODUCT.md` ก่อนทำฟีเจอร์ และ `DESIGN.md` ก่อนแตะ UI

## กติกาการทำงาน

- ทำทีละเฟส บน branch `phase-N-ชื่อ` จบเฟสแล้วหยุดรออนุมัติ
- commit เล็ก ห้าม push จนกว่าเจ้าของจะบอก
- เจ้าของสมัครบัญชี ล็อกอิน Cloudflare และ deploy ครั้งแรกเอง
- สิ่งที่ต้องดูบน iPhone จริงให้เขียนว่า "ยังไม่ได้ทดสอบ" จนกว่าเจ้าของจะยืนยัน
- ห้ามใช้บริการที่เสียเงินหรือผูกบัตร
- ห้าม commit รหัส token หรือ `.dev.vars`

## เฟส

0 วางแผน · 1 ทดลอง widget · 2 แกนระบบและ API · 3 เว็บแอป · 4 widget ตัวจริง · 5 เก็บงาน

## กติกาที่ห้ามพัง

- `ledger` เพิ่มได้อย่างเดียว แก้ย้อนหลังด้วยรายการหักล้าง
- ยอดติดลบไม่ได้ และต้องกันที่ฐานข้อมูล ไม่ใช่อ่านยอดมาเช็กใน JavaScript
- เขียน completion หรือ redemption พร้อม ledger ใน `batch()` เดียว
- แต้ม เลเวล และรอบภารกิจคำนวณที่ API ที่เดียว
- หนึ่ง completion ที่ยังไม่ยกเลิกต่อ `(quest_id, occurrence_date)`

### วิธีที่เลือกสำหรับ D1

`INSERT ... SELECT ... WHERE` หรือ `UPDATE` ที่ไม่เข้าแถวใดไม่ทำให้ `batch()` rollback จึงใช้ constraint ที่ล้มเหลวจริง:

- ตาราง `balance` แถวเดียว มี `CHECK (points >= 0)` อัปเดตด้วย trigger หลัง insert ลง `ledger` และคำนวณใหม่จาก ledger ได้เสมอ
- trigger ที่ `RAISE(ABORT)` เมื่อมีการ `UPDATE` หรือ `DELETE` แถวใน `ledger`
- partial unique index สำหรับ completion ที่ยังไม่ยกเลิก และ unique `idempotency_key`

พิสูจน์แล้วใน `test/ledger.test.ts`, `test/quests.test.ts`, `test/rewards.test.ts`

## โครงสร้างฝั่งเซิร์ฟเวอร์

- `migrations/` schema และ trigger
- `worker/rules.ts` กติกาล้วน ไม่แตะฐานข้อมูล (วัน รอบ เลเวล ค่าเฉลี่ย)
- `worker/backup.ts` สำรองและนำเข้า ให้ SQLite เขียน JSON เองเพื่อไม่ให้เกิน CPU 10 ms
- `worker/quests.ts`, `rewards.ts`, `overview.ts`, `settings.ts`, `auth.ts` ส่วน `index.ts` มีแค่ตาราง route
- route ของ widget อยู่ใน `widgetRoutes` เท่านั้น ห้ามเพิ่มคำสั่งแลก ลบ หรือแก้

## โครงสร้างฝั่งเว็บ

- `shared/` ชนิดข้อมูลของ API และการคำนวณสี ใช้ทั้งเว็บและ Worker
- `web/` React ไม่มี router หรือ state library เพิ่ม `api.ts` เก็บ cache ต่อ path และโหลดใหม่เมื่อกลับมาเปิดแอป
- ฟอร์มที่มีหน้าของตัวเองให้เรียก `useUnsaved([...ค่า])` จาก `web/router.tsx` เพื่อถามก่อนออก และเมื่อบันทึกแล้วออกด้วย `go(path, true)` ซึ่งไม่ถาม
- เว็บไม่คำนวณยอดเอง หลังทุกคำสั่งให้โหลดจาก API ใหม่
- `public/sw.js` เก็บเฉพาะตัวแอป ไม่เก็บข้อมูลจาก API และห้ามเก็บ HTML แทนไฟล์อื่น เพราะ Cloudflare ตอบไฟล์ที่ไม่มีด้วยหน้าเว็บ (200) ซึ่งเคยทำให้เปิดแล้วขาวค้างหลัง deploy
- `web/pages/WidgetSetup.tsx` ใส่ที่อยู่เว็บลงใน `widget/Todolist-Gadget.js` ตอนคัดลอก ห้ามเปลี่ยนรูปบรรทัด `const SERVER = ''`
- `design/` เป็นงานต้นแบบเก่า ไม่ใช่โค้ดที่ใช้จริง

## Widget

- `widget/Todolist-Gadget.js` ไฟล์เดียว ไม่มี dependency ตอนรัน รูปทรงใน `SHAPES` แปลงมาจาก `web/art.tsx` และการเรียงโหลตาม `web/Jar.tsx` แก้ที่ใดต้องแก้ทั้งคู่
- ตัวหนังสือบนหน้าจอโฮมวาดด้วย Itim จากเส้นใน `GLYPHS` และระยะใน `MARKS` ซึ่งสร้างด้วย `node scripts/widget-font.mjs` (ห้ามแก้มือ) สคริปต์นี้เทียบตำแหน่งสระและวรรณยุกต์กับฟอนต์จริงทุกแบบ ถ้าแก้ส่วน `Text in Itim` ให้รันใหม่
- ตัวหนังสือที่วาดเป็นรูป VoiceOver อ่านไม่ได้ แถวภารกิจจึงต้องมีชื่อใน `setAction`
- `test/widget.test.ts` รัน script จริงกับ API จริงผ่าน `test/scriptable.ts` ซึ่ง error เมื่อเรียกคำสั่งที่ตัวจำลองไม่รู้จัก ก่อนเพิ่มคำสั่งใหม่ให้เช็กเอกสาร Scriptable
- ขั้นตอนทดสอบบน iPhone อยู่ใน `widget/README.md`

## เรื่องที่ตัดสินใจแล้ว

- ไม่ใช้ `@cloudflare/vite-plugin` เพราะรุ่น 2 ไม่อ่าน `wrangler.jsonc` ให้ Vite สร้างลง `dist` แล้ว Wrangler เสิร์ฟ
- widget ใช้ปุ่ม `setAction` อย่างเดียว ไม่ทำวิธีลิงก์ (เจ้าของอนุมัติ 2026-12-23)
- Idempotency-Key ของการทำเสร็จคือ `quest:<questId>:<occurrenceDate>:<attempt>` ส่วนการแลกใช้ค่าสุ่มต่อการกดหนึ่งครั้ง
- ภารกิจครั้งเดียวใช้วันที่สร้างเป็น `occurrence_date` ค้างได้จนกว่าจะทำ ส่วนกำหนดส่งของภารกิจที่ซ้ำคือวันสุดท้ายที่ยังซ้ำ
- ภารกิจและรางวัลที่ลบเป็นการซ่อน ประวัติจึงยังอ่านชื่อและแต้มเดิมได้
- session 90 วัน ล็อกอินผิดได้ 5 ครั้งต่อ IP และ 50 ครั้งรวม ใน 15 นาที
- widget token มีได้ครั้งละหนึ่งอัน ออกใหม่แล้วอันเก่าใช้ไม่ได้ทันที
- นำเข้าไฟล์สำรองได้เฉพาะตอนที่ ledger ว่าง เพราะ ledger ลบไม่ได้ ข้อมูลส่งเป็นส่วนลง `import_parts` แล้วนำเข้าใน `batch()` เดียว ถ้ายอดไม่ตรงกับ ledger จะ rollback ทั้งหมด
- ไฟล์สำรองไม่มีรหัสผ่าน session หรือ widget token
- แก้ schema ต้องเพิ่มไฟล์ใหม่ใน `migrations/` ห้ามแก้ไฟล์เดิม เพราะระบบจริงรันไปแล้ว

## โควตาแผนฟรี (ตรวจจากเอกสาร 2026-12-23)

| รายการ | จำกัด |
|---|---|
| Workers requests | 100,000 ต่อวัน (ไฟล์ static ไม่นับ) |
| Workers CPU | 10 ms ต่อคำขอ |
| D1 อ่าน / เขียน | 5 ล้าน / 100,000 แถวต่อวัน |
| D1 ขนาด | 500 MB ต่อฐานข้อมูล |
| D1 query ต่อคำขอ | 50 (`batch()` นับเป็น 1) |
| D1 แถวหรือ BLOB | 2 MB |

- แถวที่อ่านนับตามที่ scan ต้องมี index ให้ query ที่ใช้บ่อย และ index เพิ่มจำนวนแถวที่เขียน
- รหัสผ่านใช้ PBKDF2-SHA256 25,000 รอบ วัดบนคอมเจ้าของได้ราว 4 ms ล็อกอินบนระบบจริงได้แล้ว (2026-12-23) แต่ยังไม่ได้วัดเวลา CPU ถ้าล็อกอินเจอ error 1102 ให้ลดรอบใน `scripts/set-password.mjs` รอบน้อยกว่ามาตรฐานทั่วไป จึงบังคับรหัสยาวอย่างน้อย 12 ตัวและจำกัดจำนวนครั้ง

## Scriptable (ตรวจจากเอกสาร 2026-12-23)

- เอกสารย้ายไป https://scriptable.app/docs/ (URL หน้าย่อยเดิมที่ docs.scriptable.app ตอบ 404) เติม `.md` ท้าย path เพื่ออ่านแบบ Markdown
- แอปรุ่น 1.8.5 ต้องใช้ iOS 17 ขึ้นไป
- `WidgetStack.url` ใช้ได้เฉพาะ medium และ large ส่วน small มีจุดแตะเดียว
- `addButton(title, { id })` รัน script ใน widget แล้วโหลด widget ใหม่ อ่านค่าจาก `args.widgetAction.id` ต้องใช้ iOS 17 ขึ้นไป เอกสารไม่ได้บอกวิธีปรับหน้าตาปุ่ม **ยังไม่ได้ทดสอบบนเครื่องจริง**
- `WidgetStack.setAction(title, { id })` ทำให้ทั้ง stack เป็นปุ่มโดยใช้เนื้อหาใน stack เป็นหน้าตา อ่านค่าแบบเดียวกัน iOS 17 ขึ้นไป **ใช้ได้บน iPhone จริงแล้ว** ทั้ง medium และ large (2026-12-23)
- `refreshAfterDate` เป็นเวลาเร็วที่สุด ไม่ใช่เวลาที่รับประกัน
- เอกสารเตือนว่า widget มีหน่วยความจำจำกัด ใช้มากไปจะล่ม
- Token เก็บใน `Keychain` และส่งใน header เท่านั้น

## คำสั่ง

- `npm test`, `npm run typecheck`, `npm run lint`
- รันในเครื่อง: `npm run password` (ครั้งแรก), `npm run db:local`, `npm run dev` แล้วเปิด http://localhost:8787
- แก้หน้าเว็บแบบเห็นผลทันที: เปิด `npm run dev` ค้างไว้ แล้วรัน `npm run dev:web` อีกหน้าต่าง
- test ของงานทดลอง: `npm run spike:test`
- งานทดลองเฟส 1 อยู่ใน `spike/` ดูขั้นตอนใน `spike/README.md`

## Skill

- UI ใหม่: `frontend-design` ตามด้วย `impeccable`
- ท้ายเฟสที่มี UI: `impeccable critique`, `audit`, `polish` และ `npx impeccable detect <URL ของ dev server>`
- ถ้า skill ขัดกับ `PRODUCT.md`, `DESIGN.md` หรือคำสั่งเจ้าของ ให้ยึดฝั่งโปรเจกต์
