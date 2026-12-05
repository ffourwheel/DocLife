# ทดสอบ Hybrid Search ของ DocLife

ใช้ช่องค้นเดิมในคลังเพื่อค้นชื่อ ชื่อไฟล์ เลขอ้างอิง หรือความหมาย ชุดทดสอบใช้คำค้น `ค่าซ่อมแอร์รถ` กับเอกสารที่ระบุ “เปลี่ยนคอมเพรสเซอร์เครื่องปรับอากาศ” และ `cost to fix the cooling in my car` กับเอกสารที่ระบุ “Remove the failed cabin air conditioning compressor, fit a replacement unit”

ผลจากคำตรงและผลจากเวกเตอร์รวมอันดับด้วย Reciprocal Rank Fusion (RRF, k=60) ชื่อหรือเลขอ้างอิงที่ตรงได้อันดับก่อน แต่ละเอกสารแสดงหนึ่งผล พร้อมข้อความและลิงก์ไปยังหน้า PDF หรือตำแหน่งใน Word เมื่อพบจากเนื้อหา ระบบตรวจสิทธิ์สมาชิกและตัวกรองหมวดหมู่กับชนิดไฟล์ก่อนจัดอันดับทั้งสองแบบ

## เปิดใช้งาน

- **Docker Compose** เปิดด้วย `docker compose up -d --build` แล้วรอดู `docker compose logs embeddings` จนเห็น `multilingual-e5-small-q8-v1 ready` โมเดลและ tokenizer ใช้พื้นที่ประมาณ 135 MB และดาวน์โหลดครั้งแรก อนุมานบน CPU ผ่านบริการในเครือข่าย Compose
- **รันโดยตรง** ใช้ PostgreSQL ที่ติดตั้งส่วนขยาย pgvector แล้วรัน `npm run db:setup` ใช้ Python 3.12 และรัน `python -m pip install -r scripts/embeddings/requirements.txt` ตามด้วย `python scripts/embeddings/server.py` ใน terminal แยก กำหนด `DOCLIFE_EMBEDDINGS_URL=http://127.0.0.1:8090` ให้เว็บ
- Worker สร้างเวกเตอร์ให้ตำแหน่งที่เคยอ่านไว้และไฟล์ใหม่ เมื่อโมเดลยังโหลดอยู่หรือบริการตอบไม่ทัน หน้าเว็บยังแสดงผลค้นชื่อ เลขอ้างอิง และคำตรงพร้อมข้อความแจ้ง

## วัดผล

ใช้ PostgreSQL แยกที่มี pgvector และฐานข้อมูลว่างชื่อ `doclife_search_benchmark` ตั้ง `DATABASE_URL` ให้ชี้ไปที่ฐานนี้พร้อมตั้ง `DOCLIFE_INITIAL_ADMIN_EMAIL=admin@benchmark.invalid` และ `DOCLIFE_EMBEDDINGS_URL` ใน terminal สำหรับทดสอบ แล้วรันคำสั่งด้านล่าง ฐานข้อมูลสำหรับทดสอบต้องผ่าน `pg_isready` และบริการโมเดลต้องตอบ `200` ที่ `/health` ก่อนเริ่ม

```powershell
node scripts/setup-auth.mjs
npm run benchmark:search
```

สคริปต์ใช้ Python และ `pdftotext` บน PATH สร้างเอกสารสมมติ PDF/DOCX 30 ไฟล์จาก [ชุดข้อมูลทดสอบ](../scripts/search-benchmark/corpus.json) แล้วผ่านตัวอ่านข้อความของ DocLife, worker เวกเตอร์ และฟังก์ชันค้นเดียวกับ API สคริปต์ลบข้อมูลที่เพิ่มในฐานทดสอบและไฟล์ชั่วคราวเมื่อจบ

มี 48 คำค้น แบ่งชุดปรับอันดับ 8 คำและชุดวัดผล 40 คำ ครึ่งหนึ่งเป็นภาษาไทยและอีกครึ่งเป็นภาษาอังกฤษ วัด Keyword-only, Semantic-only และ Hybrid แยกแต่ละภาษาและประเภทคำค้นด้วย Hit@1, Hit@5, Recall@5 และ P95 แต่ละคำค้นรัน 3 รอบหลังโมเดลอุ่นเครื่อง เวลารวมการสร้างเวกเตอร์คำค้นและการจัดอันดับในฐานข้อมูล

| เกณฑ์ Hybrid บนชุดวัดผล | เป้าหมายต่อภาษา |
| --- | --- |
| Hit@1 ของการค้นชื่อหรือรหัส | ≥ 95% |
| Hit@5 ของการค้นตามความหมาย | ≥ 80% |
| P95 ของการค้นทั้งหมดหลังโมเดลพร้อม | ≤ 2,000 ms |

ใช้ `npm run benchmark:search -- --keyword-only` เมื่อต้องการวัดเฉพาะการค้นคำตรง รอบนี้ใช้เป็นผลเปรียบเทียบและยังไม่ยืนยันเกณฑ์ Hybrid

## ผลรอบ Keyword-only

ทดสอบชุดวัดผลบน Windows, AMD Ryzen 7 7735HS, RAM 31 GiB, Node.js 24.22.1 และ PostgreSQL 18 โดยปิดบริการโมเดล ตารางนี้นับคำค้นทุกประเภทในชุดวัดผลภาษาละ 20 คำ

| ภาษา | Hit@1 | Hit@5 | Recall@5 | P95 |
| --- | ---: | ---: | ---: | ---: |
| ไทย | 25% | 25% | 25% | 4 ms |
| อังกฤษ | 20% | 20% | 20% | 4 ms |

ค้นชื่อหรือรหัสถูกอันดับแรกครบ 4 จาก 4 คำต่อภาษา ผล Semantic-only และ Hybrid ยังรอการวัดด้วยโมเดลจริง
