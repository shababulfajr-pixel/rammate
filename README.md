# RamMate v2.0 — แอปหาเพื่อน หาคู่ คอมมู & สุ่มแชทไม่เปิดหน้า ม.ราม (รองรับ 5,000++ คน + ระบบแอดมิน)

Production-ready Full-stack Web Application สำหรับนักศึกษามหาวิทยาลัยรามคำแหง (หัวหมาก / บางนา / ภูมิภาค) ออกแบบสถาปัตยกรรมให้รองรับผู้ใช้ **5,000++ คน** พร้อม **ระบบแอดมิน (Admin Dashboard)** ครบวงจร

## สถาปัตยกรรมรองรับ 5,000++ คน
- **Dual-Engine Database (`server/db.js`)**: ใช้ **PostgreSQL Connection Pool (`pg`, max 30 connections)** พร้อม Index ครบทุกคอลัมน์ค้นหาเมื่อกำหนด `DATABASE_URL` และสลับเป็น **SQLite WAL** อัตโนมัติเมื่อรันพัฒนาในเครื่อง
- **High-Concurrency WebSocket Hub (`server/realtime.js`)**:
  - `perMessageDeflate: false` + `maxPayload: 16KB` ลด RAM ต่อการเชื่อมต่อ ทำให้ 1 Node รองรับหลายพัน Socket พร้อมกันได้สบาย
  - **Heartbeat Ping/Pong ทุก 30 วินาที** เคลียร์การเชื่อมต่อค้างจากมือถืออัตโนมัติ
  - **Throttled Presence Broadcast (ทุก 4 วินาที)** ป้องกันปัญหา $O(N^2)$ Broadcast Storm ช่วงคนเข้าพร้อมกัน
  - **Redis Pub/Sub (`REDIS_URL`)** รองรับการขยายหลายเครื่อง (Horizontal Scaling) หลัง Load Balancer
- **Security & Abuse Protection (`server/index.js`)**: Helmet headers, Gzip compression, Rate limiting (แยก Auth & API), Per-socket anti-spam, ระบบ Block & Report, และ Graceful Shutdown
- **Pagination ทุกฟีด**: ค้นหาเพื่อน (Discover), คอมมู (Posts), แชท (Messages) และตารางผู้ใช้แอดมิน รองรับข้อมูลหลักหมื่น–หลักแสนรายการ

## ระบบแอดมิน (Admin Dashboard — RBAC Protected)
บัญชีแอดมินเริ่มต้น: `admin` / `adminram1234` (เปลี่ยนผ่าน `ADMIN_PASSWORD` ใน `.env` ก่อนขึ้นโปรดักชัน)
1. **ภาพรวมระบบ (Overview)**: ดูจำนวนสมาชิก, คนออนไลน์เรียลไทม์, คิวสุ่ม Blind Chat, สถิติตามวิทยาเขต/คณะ, RAM, DB Engine และสถานะ Redis
2. **จัดการสมาชิก (Users)**: ค้นหา/แบ่งหน้าสมาชิก 5,000++ คน, ให้/ถอดป้ายยืนยันตัวตน **Verified นศ. ม.ราม ✓**, แบน/ปลดแบนพร้อมตัด WebSocket ทันที, และแต่งตั้ง/ลดสิทธิ์แอดมิน
3. **คิวตรวจสอบรายงาน (Reports)**: จัดการรายงานพฤติกรรมไม่เหมาะสมแบบ 1 คลิก (แบนผู้ใช้ทันที / ลบโพสต์ / ปิดเคส / ยกฟ้อง)
4. **จัดการโพสต์คอมมู (Moderation)**: เห็นเจ้าของโพสต์ที่แท้จริงแม้โพสต์แบบไม่ระบุตัวตน และลบโพสต์ผิดกฎได้ทันที
5. **ประกาศสดทั่ว ม.ราม (Live Announcements)**: ส่งแถบประกาศขึ้นหน้าจอผู้ใช้ทุกคนแบบเรียลไทม์ผ่าน WebSocket
6. **ประวัติการทำงาน (Audit Logs)**: บันทึกทุกคำสั่งของแอดมินไว้ตรวจสอบย้อนหลัง

## วิธีรันและขึ้นโปรดักชัน

### 1. รันทดสอบในเครื่อง (SQLite WAL)
```bash
npm install
npm start
```

### 2. รันระบบจริงเต็มรูปแบบด้วย Docker (App + PostgreSQL 16 + Redis 7)
```bash
cp .env.example .env
# แก้ SESSION_SECRET และ ADMIN_PASSWORD ใน .env
docker compose up -d --build
```

### 3. Deploy ออนไลน์บน Vercel (1-Click Public Deploy)
[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fshababulfajr-pixel%2Frammate&project-name=rammate&repository-name=rammate)

- เปิดใช้งานได้ทันทีเป็น **Public URL** (`https://rammate.vercel.app`)
- รองรับ **PostgreSQL** (`DATABASE_URL` จาก Neon / Supabase / Vercel Postgres) เพื่อเก็บข้อมูลถาวรและรองรับ **5,000++ คน** (หากยังไม่ใส่ `DATABASE_URL` จะรันโหมดทดลองอัตโนมัติ)

### 4. Deploy ออนไลน์บน Render.com (แนะนำสำหรับ WebSocket เต็มรูปแบบ 5,000++ คน)
[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/shababulfajr-pixel/rammate)

กดปุ่มด้านบนหรือสร้าง **New Blueprint** บน Render แล้วเลือก Repository `shababulfajr-pixel/rammate` ระบบจะอ่านไฟล์ `render.yaml` และสร้าง Web Service + PostgreSQL + Redis ให้อัตโนมัติ

### 5. ทดสอบรับโหลด (Load Benchmark)
```bash
npm run loadtest
```
