# ตั้งค่า Google Login บนเครื่อง

## รันด้วย Docker Compose

1. เปิด Docker Desktop ให้ Linux engine พร้อมใช้งาน จากนั้นเปิด PowerShell ในโฟลเดอร์ DocLife ถ้ายังไม่มีไฟล์ `.env` ให้ใช้ `Copy-Item .env.example .env`
2. กรอก `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` และ `DOCLIFE_INITIAL_ADMIN_EMAIL` ใน `.env` แล้วตั้ง `BETTER_AUTH_URL=http://localhost:3000` ให้ตรงกับ Google OAuth Client ที่ลงทะเบียน `http://localhost:3000/api/auth/callback/google` เป็น Authorized redirect URI
3. กำหนด `BETTER_AUTH_SECRET` และ `DOCLIFE_POSTGRES_PASSWORD` เป็นค่าสุ่มคนละค่า ตัวอย่างคำสั่ง PowerShell ด้านล่างจะแสดงค่าสุ่มสองบรรทัด ให้คัดลอกค่าไปใส่ในไฟล์ `.env` เฉพาะเครื่อง หากมี PostgreSQL volume ของ Compose อยู่แล้ว ให้ใช้รหัสผ่านเดิมของ volume นั้น

   ```powershell
   $random = [System.Security.Cryptography.RandomNumberGenerator]::Create()
   1..2 | ForEach-Object {
     $bytes = New-Object byte[] 32
     $random.GetBytes($bytes)
     [Convert]::ToBase64String($bytes)
   }
   $random.Dispose()
   ```

4. สร้างและเปิดเว็บ

   ```powershell
   docker compose up -d --build --wait
   docker compose ps -a
   ```

   `db` และ `web` ควรแสดงสถานะ **healthy** ส่วน `db-setup` จบด้วย **Exited (0)** หลังสร้างตารางและลงทะเบียนอีเมล Admin คนแรก เปิด [http://localhost:3000](http://localhost:3000) เพื่อทดสอบ

Compose อ่าน `.env` โดยอัตโนมัติ ถ้าเก็บค่าไว้ใน `.env.local` ให้ใช้ `docker compose --env-file .env.local` นำหน้าคำสั่ง Compose ทุกคำสั่ง ฐานข้อมูลใน Docker ใช้ hostname `db` และเก็บข้อมูลไว้ใน named volume ค่า `DATABASE_URL` ในไฟล์ env ใช้สำหรับการรันนอก Docker

### ทดสอบ Issue #2

เช็กผลก่อนล็อกอินด้วยคำสั่งเหล่านี้ ควรได้ `307` พร้อมปลายทาง `/login` และ `401` ตามลำดับ

```powershell
curl.exe -I http://localhost:3000/
curl.exe -i http://localhost:3000/api/admin/members
```

เปิดเว็บแล้วล็อกอินด้วยบัญชี Admin ที่ตั้งไว้ ใช้บัญชี Google คนละบัญชีสำหรับ Admin, Member และบัญชีนอกรายชื่อ ทดสอบตามตารางด้านล่างด้วยหน้าต่างไม่ระบุตัวตน หรือออกจากระบบก่อนสลับบัญชี เทียบหน้าล็อกอินกับ [ภาพ 01](../Ref-Design/01-sign-in.png) และหน้าปฏิเสธสิทธิ์กับ [ภาพ 10](../Ref-Design/10-access-denied.png)

หากเว็บเปิดไม่ได้ ตรวจด้วย `docker compose logs db db-setup web` เมื่อทดสอบเสร็จ ใช้ `docker compose down` เพื่อหยุดบริการและเก็บข้อมูล PostgreSQL ไว้

## รันโดยใช้ Node.js และ PostgreSQL บนเครื่อง

1. ใช้ Node.js 22.19 ขึ้นไป และเตรียมฐานข้อมูล PostgreSQL สำหรับ DocLife จากนั้นรัน `npm install`
2. คัดลอก `.env.example` เป็น `.env.local` กำหนด `DATABASE_URL` ให้ตรงกับฐานข้อมูลและรัน `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"` เพื่อนำค่าที่ได้ไปใส่ใน `BETTER_AUTH_SECRET`
3. สร้าง Google OAuth Client ประเภท Web application แล้วใส่ `GOOGLE_CLIENT_ID` และ `GOOGLE_CLIENT_SECRET` เพิ่ม `http://localhost:3000/api/auth/callback/google` เป็น Authorized redirect URI หากตั้ง Google OAuth ไว้เป็น Testing ให้เพิ่มบัญชีที่จะใช้ทดสอบในรายชื่อ Test users
4. ใส่อีเมลของผู้ดูแลคลังคนแรกใน `DOCLIFE_INITIAL_ADMIN_EMAIL` แล้วรัน `npm run db:setup` ด้วยบัญชี PostgreSQL ที่สร้างตารางได้ คำสั่งนี้สร้างตาราง Better Auth และเพิ่มอีเมลแรกเมื่อคลังยังไม่มีรายชื่อสมาชิก
5. รัน `npm run dev` แล้วเปิด `http://localhost:3000` โดยใช้ host และ port ตรงกับ `BETTER_AUTH_URL` จากนั้นล็อกอินด้วยบัญชีผู้ดูแลที่กำหนด ระบบจะผูกสมาชิกกับรหัสผู้ใช้ Better Auth เมื่อเข้าคลังครั้งแรก

## ทดสอบบทบาทในฐานข้อมูลทดสอบ

ล็อกอินด้วยบัญชี Admin แล้วไปที่ **หลังบ้าน → สมาชิก → เพิ่มสมาชิก** กรอกอีเมล Google ของบัญชีทดสอบและเลือก Member รายการจะแสดงสถานะ **รอเข้าสู่ระบบ** จนกว่าบัญชีนั้นจะเข้าคลังครั้งแรก ส่วนบัญชีทดสอบที่จะใช้ดูหน้าปฏิเสธสิทธิ์ให้คงไว้นอกรายชื่อสมาชิก

| บัญชี | หน้าเว็บ | `GET /api/admin/members` |
| --- | --- | --- |
| ยังไม่ล็อกอิน | เปิดคลังแล้วไป `/login` | `401` |
| Admin | เข้าคลังและเปิดหลังบ้านได้ | `200` |
| Member | เห็นคลังเอกสารและครบกำหนด เปิด `/admin` แล้วกลับเข้าคลัง | `403` |
| Google ยืนยันแล้วและไม่มีสิทธิ์ | เห็นอีเมลของตนใน `/access-denied` และกดเลือกบัญชี Google อื่นได้ | `403` |

หลังทดสอบออกจากระบบ ให้เปิดหน้าคลังซ้ำเพื่อยืนยันว่าเซสชันถูกยกเลิก

## ทดสอบคลัง PDF และ DOCX

### R2 จำลองบนเครื่อง

เมื่อรัน `docker compose up -d --build --wait` ตามขั้นตอนด้านบน บริการ `r2-local` จะเปิด bucket จำลอง `doclife-local` ให้เว็บผ่าน S3 บน loopback ภายใน Docker และเก็บไฟล์ใน volume `r2-local-data` ตรวจว่า Wrangler แสดงสถานะพร้อมใช้งานด้วย `docker compose logs r2-local` การเริ่มครั้งแรกต้องดาวน์โหลด Wrangler

สำหรับการรันเว็บและ PostgreSQL โดยตรง ให้ติดตั้ง Poppler และตรวจว่า `pdfinfo -v` กับ `pdftotext -v` ทำงานได้ รัน `npm run db:setup` อีกครั้งถ้าใช้ฐานข้อมูลจาก Issue ก่อนหน้า เพื่อสร้างคิวและจัดคิวอ่านไฟล์เดิม จากนั้นเปิดเทอร์มินัลแยกเพื่อรัน R2 จำลองและใช้ค่า `R2_*` ตาม `.env.example` [Cloudflare R2 local development](https://developers.cloudflare.com/r2/local-development/#serve-buckets-over-the-s3-api)

ระหว่างที่เว็บรันอยู่ worker จะอ่านเอกสารในคิวเบื้องหลัง เอกสารใหม่ค้นจากชื่อได้หลังอัปโหลด และผลจากเนื้อหาจะปรากฏเมื่ออ่านเสร็จ

การค้นตามความหมายใช้บริการ `embeddings` ใน Compose ซึ่งดาวน์โหลด multilingual-e5-small แบบ ONNX ครั้งแรกและเก็บโมเดลใน volume ของเครื่อง ดูสถานะด้วย `docker compose logs embeddings` และดู [วิธีทดสอบ Hybrid Search](./Search-Benchmark.md)

```powershell
npx --yes wrangler@4.168.0 dev --config scripts/r2-local/wrangler.toml --ip 127.0.0.1 --port 8787 --persist-to .wrangler/state
```

### ทดสอบกับ private R2 จริง

1. สร้าง bucket สำหรับทดสอบบน Cloudflare R2 โดยปิด Public Development URL และ Custom Domains สร้าง S3 credentials แบบ **Object Read & Write** ที่จำกัดสิทธิ์กับ bucket ทดสอบนี้ [Cloudflare R2 S3 credentials](https://developers.cloudflare.com/r2/get-started/s3/)
2. คัดลอก `.env` เป็น `.env.r2-test` แล้วกรอก `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID` และ `R2_SECRET_ACCESS_KEY` ให้ตรงกับ bucket ทดสอบ DocLife จะสร้าง S3 endpoint จาก Account ID อัตโนมัติ
3. หยุด Compose ชุด local ด้วย `docker compose down` เพื่อคืนพอร์ต 3000 แล้วรันคำสั่งด้านล่างเพื่อใช้ฐานข้อมูลแยกสำหรับทดสอบกับ R2 จริง เมื่อทดสอบเสร็จให้หยุดชุดนี้ด้วย `docker compose --env-file .env.r2-test -p doclife-r2-test down`

```powershell
docker compose --env-file .env.r2-test -p doclife-r2-test up -d --build --wait web
```

ถ้าไฟล์เดิมมี `R2_ENDPOINT` เป็น URL ของ R2 จำลอง ให้ลบบรรทัดนั้นจาก `.env.r2-test` เพื่อให้ DocLife ใช้ Account ID สำหรับ bucket ที่ใช้ endpoint เฉพาะเขต เช่น EU ให้เพิ่ม `R2_ENDPOINT` เป็น S3 endpoint ที่ Cloudflare แสดง

### ตรวจผลในแต่ละโหมด

ใช้ PDF หลายหน้าและ DOCX ที่สร้างจากข้อมูลสมมติ สลับทดสอบแบบเลือกและลากไฟล์ในหน้าตาม [ภาพ 02](../Ref-Design/02-library.png) และ [ภาพ 04](../Ref-Design/04-upload-document.png)

- ตั้งชื่อที่แสดงต่างจากชื่อไฟล์ ดูว่ารายการมีชื่อทั้งสอง ผู้เพิ่ม วันที่ และสถานะ แล้วโหลดหน้าใหม่และเปิดจากอีกบัญชีที่เป็นสมาชิก
- เปิด PDF ในหน้าเอกสาร ตรวจคำขอที่ส่ง `Range: bytes=0-31` ผ่าน Network หรือเครื่องมือ HTTP ที่ใช้เซสชันทดสอบ ควรได้ `206` และหัวข้อ `Content-Range: bytes 0-31/…`
- ดาวน์โหลดทั้ง PDF และ DOCX เทียบชื่อและ SHA-256 กับไฟล์ต้นฉบับด้วย `Get-FileHash` จากนั้นลองใช้ URL ไฟล์เดียวกันในเบราว์เซอร์ที่ออกจากระบบและบัญชีนอกรายชื่อ ควรได้ `401` และ `403` ตามลำดับ
- ลองอัปโหลด PDF 101 หน้า ไฟล์ใหญ่กว่า 25 MB และ ZIP ที่เปลี่ยนนามสกุลเป็น DOCX ควรเห็นข้อความแจ้งเหตุและรายการต้องไม่ปรากฏ

คลังแสดงรายการหลังจากพื้นที่เก็บไฟล์และ PostgreSQL บันทึกสำเร็จทั้งคู่ เมื่อบันทึกฐานข้อมูลล้มเหลว ระบบพยายามลบไฟล์ต้นฉบับทันที การอัปโหลดครั้งต่อไปจะตรวจรายการค้างเกิน 15 นาทีและลองเก็บกวาดซ้ำ

ดู [คู่มือสำรอง กู้คืน และตรวจรับระบบ](./Archive-Recovery-and-Acceptance.md) สำหรับการซ้อมกู้คืนทั้ง PostgreSQL และไฟล์ต้นฉบับตาม object key
