# ใช้ Better Auth และ Cloudflare R2 กับ DocLife

DocLife ใช้ Better Auth สำหรับ Google Login และเก็บเซสชันใน PostgreSQL พร้อมเก็บ PDF/DOCX ต้นฉบับใน private bucket ของ Cloudflare R2 ผ่าน S3 API การพัฒนาเริ่มด้วย R2 จำลองบนเครื่องและทดสอบกับ bucket จริงแยกกันเพื่อให้ตรวจความเข้ากันได้โดยใช้ไฟล์ตัวอย่าง ฐานข้อมูล ดัชนี และการสร้าง embeddings รันบนเครื่อง โดยไฟล์ต้นฉบับเก็บบน Cloudflare เมื่อใช้ R2 จริง
