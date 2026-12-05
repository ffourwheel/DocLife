# สำรอง กู้คืน และตรวจรับ DocLife

เริ่มจาก [ตั้งค่า Google Login และรันบนเครื่อง](./Local-Auth-Setup.md) ใช้ Compose project และ bucket สำหรับทดสอบโดยเฉพาะเมื่อซ้อมกู้คืนและตรวจรับ เก็บ PostgreSQL, pgvector, เวอร์ชันโค้ด และ `BETTER_AUTH_SECRET` ให้ตรงกับระบบต้นทาง เก็บ secret แยกจาก backup ในที่จำกัดสิทธิ์

## เข้าโหมดสำรองและกู้คืน

ใช้ Node.js ตาม `package.json` และติดตั้ง PostgreSQL client tools ให้ `pg_dump`, `pg_restore` และ `createdb` อยู่บน PATH ใช้ `pg_dump` รุ่นเดียวกับหรือใหม่กว่าเซิร์ฟเวอร์ สำหรับ Compose ใช้ PostgreSQL 17 เป็นอย่างต่ำ รัน `npm ci` ครั้งแรกที่ใช้คำสั่งจากเครื่อง

หยุดเว็บก่อนเริ่มเพื่อให้ฐานข้อมูลและ object keys คงที่ตลอดรอบสำรอง รวมถึงหยุด DocLife ทุกตัวที่เขียนเข้าคลังเดียวกัน สำหรับ Compose ให้ปิดแอปและเปิดเฉพาะบริการที่ใช้ระหว่างซ่อมบำรุง โดยคง project name และ env file ของคลังเดิมไว้

```powershell
docker compose stop r2-local web
docker compose -f compose.yaml -f compose.archive.yaml up -d --wait db
docker compose -f compose.yaml -f compose.archive.yaml up -d --no-deps --force-recreate web
docker compose -f compose.yaml -f compose.archive.yaml up -d --no-deps --force-recreate --wait r2-local
```

ถ้าใช้ Cloudflare R2 จริง ให้ข้ามคำสั่งเปิด `r2-local` ถ้ารันเว็บด้วย Node โดยตรง ให้หยุด Next.js และคง PostgreSQL กับบริการ S3 ไว้

สร้าง `.env.archive` สำหรับคำสั่งบนเครื่อง ค่าตัวอย่างนี้ใช้กับ R2 จำลองและ Compose override

```dotenv
PGHOST=127.0.0.1
PGPORT=55432
PGUSER=doclife
PGPASSWORD=<รหัสผ่าน DOCLIFE_POSTGRES_PASSWORD>
PGDATABASE=doclife
R2_BUCKET=doclife-local
R2_ACCESS_KEY_ID=doclife-local
R2_SECRET_ACCESS_KEY=doclife-local-test-secret
```

สำหรับ Cloudflare R2 จริง ใช้ค่า bucket และ credentials ของคลังที่กำลังสำรองหรือกู้คืน พร้อม `R2_ACCOUNT_ID` หรือ `R2_ENDPOINT` ที่ชี้ไปยัง S3 endpoint บน HTTPS สำหรับ PostgreSQL ที่รันโดยตรงให้ปรับ `PGPORT` และค่าฐานข้อมูลให้ตรงกับเครื่อง ตัวแปรที่ตั้งใน shell มีลำดับก่อน `.env.archive`

## สำรองและกู้คืน

1. เลือกโฟลเดอร์สำรองใหม่และรันคำสั่งด้านล่าง กรณีสำรองล้มเหลว ให้แก้สาเหตุแล้วเริ่มในโฟลเดอร์ใหม่ รอบที่สำเร็จจะมี `manifest.json` พร้อม hash ของ dump และต้นฉบับทุกไฟล์ที่คลังเผยแพร่แล้ว

   ```powershell
   New-Item -ItemType Directory -Force .doclife-backups
   npm run archive -- backup .doclife-backups/drill-01
   ```

2. เตรียมฐานข้อมูลใหม่บน PostgreSQL ที่ติดตั้ง pgvector กับ bucket ว่างแยกจากต้นทาง เมื่อใช้ R2 จำลองให้ใช้ Compose project ใหม่พร้อม volume ของตัวเอง และหยุด project เดิมก่อนเพื่อคืนพอร์ตทั้งสามพอร์ต เปิด project ใหม่ด้วยขั้นตอนซ่อมบำรุงด้านบนโดยเติม `-p doclife-restore` ในคำสั่ง Compose ทุกบรรทัด ฐาน `doclife` ที่เพิ่งถูกสร้างโดย PostgreSQL ใช้เป็นปลายทางได้ทันที สำหรับเซิร์ฟเวอร์เดิมที่ต้องการแยกฐาน ให้ใช้ `createdb` สร้างฐานใหม่และตั้งค่าเว็บให้เชื่อมฐานนั้นก่อนเปิดใช้งาน
3. แก้ `.env.archive` ให้ตรงกับปลายทาง แล้วรัน `npm run archive -- restore .doclife-backups/drill-01` คำสั่งตรวจ SHA-256 ก่อนเขียนไฟล์ ใช้ object key เดิม และคืน PostgreSQL ในธุรกรรมเดียว ไฟล์ปลายทางที่มีอยู่และตรงกับ hash ใช้ต่อได้เมื่อรันซ้ำหลังงานขาดช่วง หาก key ซ้ำแต่เนื้อหาแตกต่าง ให้ตรวจการตั้งค่าปลายทางก่อนลองอีกครั้ง
4. กลับสู่ Compose ปกติด้วยคำสั่งด้านล่าง รันโดยใช้ project และ env file ของปลายทาง ข้าม `r2-local` เมื่อใช้ Cloudflare R2 จริง

   ```powershell
   docker compose stop r2-local web
   docker compose up -d --build --force-recreate --wait
   ```

   สำหรับ R2 จริง ใช้ `docker compose up -d --build --force-recreate --wait web embeddings` จากนั้นเปิดคลังด้วย Admin และ Member ค้นทั้งชื่อและคำที่อยู่เฉพาะในเนื้อหา เปิดต้นฉบับจากผลค้น แล้วเทียบ SHA-256 ของไฟล์ดาวน์โหลดกับไฟล์ตัวอย่าง ตรวจหมวดหมู่ วันครบกำหนด และสิทธิ์สมาชิกหลังคืนฐานข้อมูลด้วย

ชุดสำรองมีต้นฉบับและฐานข้อมูลที่รวมข้อมูลบัญชีและเนื้อหาที่ใช้ค้น เก็บในพื้นที่เข้ารหัสและจำกัดสิทธิ์ การย้ายไฟล์ใช้ manifest ที่แมป object key กับชื่อไฟล์สำรอง ส่วนไฟล์ของรายการอัปโหลดที่ยังไม่สำเร็จและไฟล์ของรายการที่ถูกลบแล้วอยู่นอกชุดต้นฉบับที่คืนได้

## ตรวจรับด้วยเอกสารสมมติ

ใช้ Admin, Member และบัญชี Google ที่อยู่นอกรายชื่อ คนละ browser profile เพื่อแยก session ใช้ PDF และ DOCX ที่มีข้อความเฉพาะ คำค้นตามความหมาย วันที่ และชื่อไทยยาวในเอกสาร

| ขั้นตอน | ผลที่ต้องยืนยัน |
| --- | --- |
| Google Login และสิทธิ์ | ส่งต่อถึง Google และกลับเข้าคลัง Admin เพิ่ม Member แล้ว Member เข้าคลังได้ บัญชีนอกรายชื่อไป `/access-denied` และเมื่อถอนสิทธิ์ สมาชิกเข้า API ไม่ได้แม้ยังมี session |
| อัปโหลดและจัดหมวด | Member เลือกหรือลาก PDF และ DOCX เข้าเว็บ Admin สร้างหรือแก้หมวดและเห็นจำนวนเอกสาร รายการยังอยู่หลังรีโหลด Member แก้ได้เฉพาะเอกสารของตน |
| ค้นและเปิดไฟล์ | ค้นชื่อ เลขอ้างอิง คำในเนื้อหา และความหมาย ใช้ตัวกรองทั้งสองชนิด เปิดตำแหน่งที่ตรงใน PDF หรือ Word และตรวจ hash ของไฟล์ดาวน์โหลด |
| วันครบกำหนด | แก้วันที่จากหน้ารายละเอียด เปิดหน้าครบกำหนดแล้วพบเอกสารในกลุ่มที่ถูกต้องเมื่อเทียบกับเวลาไทย |
| ลบและเก็บกวาด | Member ลบไม่ได้ Admin ลบไฟล์ที่ค้นจากเนื้อหาและตามความหมายได้แล้ว ตรวจผลค้นทันทีและเข้าลิงก์ไฟล์เดิมแล้วได้ 404 ตรวจ PostgreSQL และ S3 ตามขั้นตอนด้านล่าง |

ทดสอบ worker ในคลังทิ้งได้ บันทึก UUID และ object key ของไฟล์ที่จัดดัชนีแล้ว ยืนยันว่ามีแถวใน `archive_document_locations` และ `archive_document_vectors` แล้วจำลอง lease ที่ค้างด้วย SQL ด้านล่าง ให้ฟอร์มหลังบ้านลบรายการนี้ แล้วตรวจว่า `archive_documents`, `index_jobs`, `archive_document_locations` และ `archive_document_vectors` ไม่มีแถวของ UUID เดิม ตรวจ `archive_document_deletions.object_key` เป็น `NULL` หลังลบ S3 สำเร็จ และลอง GetObject ด้วย key เดิมให้ได้ 404 หากต้องการทดสอบ retry ให้ใช้ S3 จำลอง หยุด endpoint ชั่วคราวก่อนกดลบ เปิดกลับหลังพบว่า `attempts` เพิ่ม แล้วรอ worker ทำงานตาม `retry_at`

```sql
INSERT INTO index_jobs (document_id, attempts, lease_token, run_after)
VALUES ('<document-uuid>', 1, gen_random_uuid(), now() + interval '2 minutes');
```

## ตรวจหน้าจอเทียบ Theme

ใช้ [Theme และภาพอ้างอิงทั้ง 10 แบบ](../Ref-Design/DocLife-Theme.md) ทดสอบที่ 1440 และ 390 px สังเกตชื่อไทยยาว ปุ่มและตาราง การเลื่อนแนวนอนภายในตาราง และขอบเขตโฟกัส ใช้ Tab, Shift+Tab, Enter และ Escape ตรวจ dialog ตั้งแต่เปิดจนกลับไปปุ่มเดิม ใช้ Network throttling หรือจำลอง 503 ใน browser บนระบบทดสอบเพื่อดูสถานะโหลดและข้อผิดพลาด

| แบบ | จุดตรวจ |
| --- | --- |
| 01 เข้าสู่ระบบ | ปุ่ม Google ด้วย Tab, สถานะกำลังเข้าสู่ระบบและ Google callback ผิดพลาด |
| 02 คลัง | คลังว่าง, รายการชื่อยาว, เมนูและตัวกรองบนหน้าต่างแคบ |
| 03 ผลค้น | กำลังโหลด, ไม่มีผล, ค้นล้มเหลว, snippet, ตัวกรองและทางไปต้นฉบับ |
| 04 อัปโหลด | ลากไฟล์, ไฟล์ผิดชนิด, loading, focus trap และคืนโฟกัส |
| 05 รายละเอียด | PDF และ Word, ไฟล์เปิดไม่ได้, วันครบกำหนด และ dialog แก้ไข |
| 06 ครบกำหนด | ครบทั้งสามกลุ่ม กลุ่มที่ว่าง และลิงก์เปิดรายละเอียด |
| 07 สมาชิก | ตาราง ชื่ออีเมลยาว เงื่อนไข Admin คนสุดท้าย และ dialog คืนโฟกัส |
| 08 เอกสารหลังบ้าน | ตารางว่าง ตัวกรอง สถานะกำลังลบ และลบล้มเหลวแล้วลองใหม่ |
| 09 หมวดหมู่ | เพิ่ม เปลี่ยนชื่อ ชื่อซ้ำ และจำนวนเอกสารก่อนย้ายหมวด |
| 10 ปฏิเสธสิทธิ์ | อีเมลยาว ปุ่มเข้าสู่ระบบอีกบัญชีและ Tab ไปยังปุ่ม |

## Bucket จริงและ benchmark

ใช้ S3 credentials แบบอ่านและเขียนของ bucket ทดสอบที่ตั้งไว้ใน `.env.archive` แล้วรัน `npm run archive -- probe <ชื่อ-bucket-ทดสอบ>` คำสั่งสร้างไฟล์ข้อความสมมติใน `doclife-checks/` อ่านเทียบไบต์ ลบ แล้วตรวจว่า GetObject ตอบ 404 ใช้ไฟล์ PDF/DOCX สมมติทดสอบจากหน้าเว็บเพิ่มเติมตาม [คู่มือรันบนเครื่อง](./Local-Auth-Setup.md)

รัน [benchmark ค้นเอกสาร](./Search-Benchmark.md) บนฐานแยก บันทึก OS, CPU, RAM, Node.js, PostgreSQL, รุ่นโมเดล, Hit@1, Hit@5, Recall@5 และ P95 รัน Keyword-only โดยปิดโมเดลเพื่อเป็น baseline วัด cold start แยกโดยจับเวลาจากเริ่มบริการจน `/health` ตอบ `200` และจดว่าดาวน์โหลดใหม่หรือใช้ไฟล์โมเดลจาก cache จากนั้นรัน benchmark เพื่อวัดผลค้นเมื่อ warm

## ผลตรวจบนเครื่อง 5 ธันวาคม 2569

| รายการ | ผล |
| --- | --- |
| สำรองและกู้คืน | ใช้ PostgreSQL 18 และ S3 จำลอง กู้คืนในฐานและ bucket แยก ค้นชื่อและเปิดต้นฉบับที่มี bytes ตรงกับไฟล์ก่อนสำรอง คำสั่งปฏิเสธ dump ที่ hash ผิด ปลายทางที่ key เดิมมีเนื้อหาต่างกัน และฐานข้อมูลที่มีข้อมูลอยู่แล้ว |
| เส้นทางของ Admin และ Member | ผ่าน Next.js API และ PostgreSQL โดยจำลอง Google OAuth และ S3 ทดสอบเพิ่มสมาชิก ปฏิเสธบัญชีนอกรายชื่อ เปิดและดาวน์โหลดไฟล์ PDF/DOCX ค้นเนื้อหา จัดหมวด ตั้งวันครบกำหนด และห้าม Member แก้ไฟล์ของผู้อื่น การตรวจรับด้วยบัญชี Google และระบบจัดเก็บจริงยังรอรอบทดสอบ |
| ลบระหว่างมีงานค้าง | Admin ลบได้ขณะที่มี lease ค้าง คำค้นเดิมตัดรายการทันทีและลิงก์ไฟล์ตอบ 404 แถวเอกสาร คิว ตำแหน่งข้อความ และข้อมูลเวกเตอร์ทดสอบถูกลบ จำลอง S3 ตอบ 503 แล้ว worker ลบไฟล์ได้หลังถึงเวลาลองซ้ำ |
| หน้าจอ | เปิดครบ 10 แบบใน Chromium ที่ความกว้าง 1440 และ 390 px ตรวจชื่อไทยยาว การล้นจอ การเปิด dialog ด้วยคีย์บอร์ด ลำดับ Tab และการคืนโฟกัสเมื่อ Escape รวมถึงค้นหาแบบโหลด ไม่มีผล และ 503 |
| R2 จริงและโมเดล | ยังไม่มีค่าของ bucket ทดสอบจริงในสภาพแวดล้อมนี้ และดาวน์โหลดไฟล์โมเดลจาก Hugging Face ไม่ได้ จึงยังรอผล R2 และ benchmark ตอน cold หรือ warm |

รอบ Keyword-only ใช้ Windows, AMD Ryzen 7 7735HS, 16 logical CPUs, RAM 31 GiB, Node.js 24.22.1 และ PostgreSQL 18 ปิด embedding model และใช้ PyMuPDF ผ่านตัวเรียกแทน Poppler ในชุดทดสอบ อ่านเอกสารสมมติ 30 ไฟล์และวัดชุดประเมินภาษาละ 20 คำ รอบละ 3 ครั้ง

| ภาษา | Hit@1 | Hit@5 | Recall@5 | P95 |
| --- | ---: | ---: | ---: | ---: |
| ไทย | 25% | 25% | 25% | 2 ms |
| อังกฤษ | 20% | 20% | 20% | 3 ms |

ผลค้นชื่อหรือรหัสขึ้นอันดับแรกครบ 4 จาก 4 คำต่อภาษา
