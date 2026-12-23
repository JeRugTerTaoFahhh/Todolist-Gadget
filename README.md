# Todolist-Gadget

Todo list ส่วนตัวที่ทำเสร็จแล้วได้แต้ม แต้มสะสมในโหล เอาไปแลกรางวัลที่ตั้งเอง ดูและกดเสร็จได้จาก widget บน iPhone

ใช้คนเดียว รันบน Cloudflare Workers แผนฟรี และแสดง widget ผ่านแอป [Scriptable](https://apps.apple.com/th/app/scriptable/id1405459188) ซึ่งฟรีเช่นกัน

## ต้องมีอะไร

- Windows และ [Node.js](https://nodejs.org) 24 ขึ้นไป
- บัญชี Cloudflare แผนฟรี ไม่ต้องผูกบัตร
- iPhone ที่ใช้ iOS 17 ขึ้นไป (เฉพาะ widget)

## รันบนคอม

เปิด PowerShell ในโฟลเดอร์โปรเจกต์ แล้วรันทีละคำสั่ง

```powershell
npm install
```

ตั้งรหัสผ่านเข้าเว็บ กด Enter เพื่อให้สุ่มให้

```powershell
npm run password
```

```powershell
npm run db:local
```

```powershell
npm run dev
```

เปิด http://localhost:8787 ข้อมูลในเครื่องแยกจากระบบจริง

## Deploy

ครั้งแรกต้องล็อกอิน Cloudflare ก่อน

```powershell
npx wrangler login
```

```powershell
npm run deploy
```

```powershell
npm run db:remote
```

URL ที่ลงท้ายด้วย `.workers.dev` คือเว็บของคุณ ครั้งแรก `deploy` จะสร้างฐานข้อมูลและเขียน `database_id` ลง `wrangler.jsonc` ให้ ถ้าใช้ repo นี้กับบัญชี Cloudflare อื่น ให้ลบ `database_id` เดิมออกก่อน

**อัปเดตครั้งต่อไป** ให้รัน `npm run db:remote` ก่อน `npm run deploy` เพราะโค้ดใหม่อาจต้องใช้ตารางใหม่

เปลี่ยนรหัสผ่านหรือลืมรหัส ให้รัน `npm run password` แล้ว `npm run deploy`

## บน iPhone

1. เปิดเว็บใน Safari แล้วล็อกอิน
2. แตะแชร์ เลือก "เพิ่มไปยังหน้าจอโฮม" เพื่อเปิดแบบแอป
3. ทำตามหน้า **ปรับแต่ง > Widget บน iPhone** ในเว็บ

ถ้าโค้ด widget เปลี่ยน ให้คัดลอก script จากหน้านั้นไปวางทับอันเดิม token เดิมยังใช้ได้ รายการทดสอบอยู่ใน [widget/README.md](widget/README.md)

iOS เป็นคนเลือกเวลาอัปเดต widget สิ่งที่แก้ในเว็บจึงไปถึงช้ากว่าเว็บได้

## สำรองข้อมูล

**ปรับแต่ง > สำรองข้อมูล** ได้ไฟล์ JSON หนึ่งไฟล์ ไม่มีรหัสผ่านหรือ token แต่มีภารกิจและประวัติทั้งหมด จึงควรเก็บเป็นส่วนตัว

นำกลับเข้าได้เฉพาะฐานข้อมูลที่ยังไม่มีประวัติแต้ม เพราะประวัติแต้มเพิ่มได้อย่างเดียว ถ้าไฟล์ไม่ครบหรือยอดไม่ตรง ระบบจะไม่นำเข้าอะไรเลย

## ตรวจโค้ด

```powershell
npm test
```

```powershell
npm run typecheck
```

```powershell
npm run lint
```

## อ่านต่อ

- [PRODUCT.md](PRODUCT.md) ขอบเขตและกติกาแต้ม
- [DESIGN.md](DESIGN.md) หน้าตาและเหตุผล
- [CLAUDE.md](CLAUDE.md) โครงสร้าง กติกาที่ห้ามพัง และเรื่องที่ตัดสินใจแล้ว
