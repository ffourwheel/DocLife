# ตั้งค่า Google Login บนเครื่อง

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
