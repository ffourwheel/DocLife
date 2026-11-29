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

เปิดเว็บแล้วล็อกอินด้วยบัญชี Admin ที่ตั้งไว้ สำหรับบัญชี Member ให้เปิด PostgreSQL ใน container แล้วเพิ่มอีเมลของบัญชี Google ที่ต้องการทดสอบ

```powershell
docker compose exec db psql -U doclife -d doclife
```

```sql
INSERT INTO memberships (email, role)
VALUES (lower('member@example.com'), 'member')
ON CONFLICT (email) DO NOTHING;
\q
```

ใช้บัญชี Google คนละบัญชีสำหรับ Admin, Member และบัญชีนอกรายชื่อ ทดสอบตามตารางด้านล่างด้วยหน้าต่างไม่ระบุตัวตน หรือออกจากระบบก่อนสลับบัญชี เทียบหน้าล็อกอินกับ [ภาพ 01](../Ref-Design/01-sign-in.png) และหน้าปฏิเสธสิทธิ์กับ [ภาพ 10](../Ref-Design/10-access-denied.png)

หากเว็บเปิดไม่ได้ ตรวจด้วย `docker compose logs db db-setup web` เมื่อทดสอบเสร็จ ใช้ `docker compose down` เพื่อหยุดบริการและเก็บข้อมูล PostgreSQL ไว้

## รันโดยใช้ Node.js และ PostgreSQL บนเครื่อง

1. ใช้ Node.js 22.19 ขึ้นไป และเตรียมฐานข้อมูล PostgreSQL สำหรับ DocLife จากนั้นรัน `npm install`
2. คัดลอก `.env.example` เป็น `.env.local` กำหนด `DATABASE_URL` ให้ตรงกับฐานข้อมูลและรัน `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"` เพื่อนำค่าที่ได้ไปใส่ใน `BETTER_AUTH_SECRET`
3. สร้าง Google OAuth Client ประเภท Web application แล้วใส่ `GOOGLE_CLIENT_ID` และ `GOOGLE_CLIENT_SECRET` เพิ่ม `http://localhost:3000/api/auth/callback/google` เป็น Authorized redirect URI หากตั้ง Google OAuth ไว้เป็น Testing ให้เพิ่มบัญชีที่จะใช้ทดสอบในรายชื่อ Test users
4. ใส่อีเมลของผู้ดูแลคลังคนแรกใน `DOCLIFE_INITIAL_ADMIN_EMAIL` แล้วรัน `npm run db:setup` ด้วยบัญชี PostgreSQL ที่สร้างตารางได้ คำสั่งนี้สร้างตาราง Better Auth และเพิ่มอีเมลแรกเมื่อคลังยังไม่มีรายชื่อสมาชิก
5. รัน `npm run dev` แล้วเปิด `http://localhost:3000` โดยใช้ host และ port ตรงกับ `BETTER_AUTH_URL` จากนั้นล็อกอินด้วยบัญชีผู้ดูแลที่กำหนด ระบบจะผูกสมาชิกกับรหัสผู้ใช้ Better Auth เมื่อเข้าคลังครั้งแรก

## ทดสอบบทบาทในฐานข้อมูลทดสอบ

เพิ่มอีเมลของบัญชีทดสอบใน PostgreSQL ก่อนล็อกอินด้วยบทบาท Member

```sql
INSERT INTO memberships (email, role) VALUES ('member@example.com', 'member');
```

เปลี่ยนตัวอย่างเป็นอีเมลของบัญชี Google ที่จะใช้ทดสอบ ส่วนบัญชีทดสอบที่จะใช้ดูหน้าปฏิเสธสิทธิ์ให้คงไว้นอกรายชื่อสมาชิก

| บัญชี | หน้าเว็บ | `GET /api/admin/members` |
| --- | --- | --- |
| ยังไม่ล็อกอิน | เปิดคลังแล้วไป `/login` | `401` |
| Admin | เข้าคลังและเปิดหลังบ้านได้ | `200` |
| Member | เห็นคลังเอกสารและครบกำหนด เปิด `/admin` แล้วกลับเข้าคลัง | `403` |
| Google ยืนยันแล้วและไม่มีสิทธิ์ | เห็นอีเมลของตนใน `/access-denied` และกดเลือกบัญชี Google อื่นได้ | `403` |

หลังทดสอบออกจากระบบ ให้เปิดหน้าคลังซ้ำเพื่อยืนยันว่าเซสชันถูกยกเลิก
