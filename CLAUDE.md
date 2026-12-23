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

ต้องพิสูจน์ด้วย test ในเฟส 2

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
- CPU 10 ms อาจไม่พอสำหรับ hash รหัสผ่านแบบหนัก เฟส 2 ต้องวัดบน Worker จริง แล้วเลือกจำนวนรอบให้พอดี โดยชดเชยด้วยรหัสผ่านที่สุ่มยาวและการจำกัดจำนวนครั้ง

## Scriptable (ตรวจจากเอกสาร 2026-12-23)

- เอกสารย้ายไป https://scriptable.app/docs/ (URL หน้าย่อยเดิมที่ docs.scriptable.app ตอบ 404) เติม `.md` ท้าย path เพื่ออ่านแบบ Markdown
- แอปรุ่น 1.8.5 ต้องใช้ iOS 17 ขึ้นไป
- `WidgetStack.url` ใช้ได้เฉพาะ medium และ large ส่วน small มีจุดแตะเดียว
- `addButton(title, { id })` รัน script ใน widget แล้วโหลด widget ใหม่ อ่านค่าจาก `args.widgetAction.id` ต้องใช้ iOS 17 ขึ้นไป เอกสารไม่ได้บอกวิธีปรับหน้าตาปุ่ม **ยังไม่ได้ทดสอบบนเครื่องจริง**
- `WidgetStack.setAction(title, { id })` ทำให้ทั้ง stack เป็นปุ่มโดยใช้เนื้อหาใน stack เป็นหน้าตา อ่านค่าแบบเดียวกัน iOS 17 ขึ้นไป เฟส 1 ทดลองวิธีนี้เทียบกับ `stack.url` **ยังไม่ได้ทดสอบบนเครื่องจริง**
- `refreshAfterDate` เป็นเวลาเร็วที่สุด ไม่ใช่เวลาที่รับประกัน
- เอกสารเตือนว่า widget มีหน่วยความจำจำกัด ใช้มากไปจะล่ม
- Token เก็บใน `Keychain` และส่งใน header เท่านั้น

## คำสั่ง

- `npm test`, `npm run typecheck`
- งานทดลองเฟส 1 อยู่ใน `spike/` ดูขั้นตอนใน `spike/README.md`

## Skill

- UI ใหม่: `frontend-design` ตามด้วย `impeccable`
- ท้ายเฟสที่มี UI: `impeccable critique`, `audit`, `polish` และ `npx impeccable detect <URL ของ dev server>`
- ถ้า skill ขัดกับ `PRODUCT.md`, `DESIGN.md` หรือคำสั่งเจ้าของ ให้ยึดฝั่งโปรเจกต์
