# Changelog — LED Screen Studio

บันทึกการเปลี่ยนแปลงและฟีเจอร์ในแต่ละเวอร์ชันของ **LED Screen Studio (`SecondScreenDisplayControl`)**

---

## [1.0.7] - 2026-12-12

### Fixed
- **แก้ปัญหา Window / Screen Capture กระพริบเหมือนรีเฟรชตลอดเวลา** — เปิดใช้ **Windows Graphics Capture (WGC)** กลับมา และปรับเฟรมเรตการจับหน้าต่างเป็น `30fps` เพื่อให้จับภาพโปรแกรมที่เร่งความเร็วด้วย GPU (เช่น OBS, AVerTV, PotPlayer, Windows Camera, Chrome) ได้ลื่นไม่กระพริบทั้งบนหน้าควบคุมและจอ LED
- **ปรับปรุงระบบ Camera / Capture Card และป้องกันการเปิดกล้องโน้ตบุ๊กเอง** — ไม่ให้ fallback ไปเปิดกล้องโน้ตบุ๊กโดยอัตโนมัติเมื่อยังไม่ได้เลือกอุปกรณ์, เพิ่มโหมด fallback ไม่บังคับความละเอียด `1080p` เพื่อรองรับการ์ดจับภาพรุ่น SD/Analog (`720×576`/`720×480`), เชื่อมต่อใหม่ตามชื่ออุปกรณ์อัตโนมัติเมื่อย้ายพอร์ต USB และแสดงข้อความสาเหตุ error จริงบนการ์ดพรีวิว

---

## [1.0.6] - 2026-12-12

### Added
- **ระบบ Web Remote ควบคุมผ่านมือถือ** — ไม่ต้องลงแอปเพิ่ม ใช้งานผ่านเบราว์เซอร์ (Safari / Chrome) บนมือถือที่ต่อ Wi-Fi หรือ Hotspot เดียวกัน
  - ฝัง **HTTP + Server-Sent Events (SSE) Server** ในตัวแอป พร้อมสร้าง **QR Code** แบบออฟไลน์และเลือก Network Adapter (Wi-Fi / Hotspot / LAN) ได้
  - ระบบป้องกันด้วย **รหัส PIN 4 หลัก** พร้อมปุ่มสุ่ม PIN ใหม่, สวิตช์เปิด/ปิดการบังคับใช้ PIN และแสดงจำนวนมือถือที่เชื่อมต่ออยู่
  - **ภาพพรีวิวจอ LED สดบนมือถือ (Live Program Preview)** พร้อมสวิตช์เปิด/ปิดการดึงภาพ
  - หน้าจอควบคุมสำหรับมือถือ 4 แท็บกดง่าย: **Sources** (+ แถบคุม Media/Playlist), **Timer** (Countdown / Count-Up), **Overlays** (เปิด/ปิด โลโก้ นาฬิกา Timer PiP และแก้ป้ายตัววิ่งสด), **เสียง/จอ** + ปุ่มฉุกเฉิน `Blackout`, `Freeze`, `Cut/Fade`, `TAKE`, `เปิด/ปิดจอ LED`

---

## [1.0.5] - 2026-12-11

### Added
- **ปรับขนาดจอแสดงผล Input Sources** — เพิ่มปุ่ม `-` / Slider / `+` ปรับความกว้างการ์ดใน Multiview Grid (`150px–360px`) และจดจำค่าอัตโนมัติ
- **ปรับขนาดจอแสดงผลหลัก (Stage Monitor)** — เพิ่มตัวเลือก `S / M / L` สำหรับจอ Program / Preview บนหน้าควบคุมหลัก

---

## [1.0.4] - 2026-12-11

### Added
- **โหมดจับเวลานับขึ้น (`Count-Up 00:00`)** — เริ่มนับจาก `00:00` ขึ้นไป พร้อมตั้งค่านาที/วินาทีเป้าหมายให้เปลี่ยนตัวเลขเป็น **สีแดง** และเลือกเปิด/ปิดการกะพริบเมื่อเกินกำหนดได้

### Fixed
- **CI/CD GitHub Actions Windows Release** — ปรับ Workflow การ build `.exe` บน `windows-latest` (`--publish never` ร่วมกับ `gh release upload`) ให้อัปโหลดทั้ง Portable `.exe` และ Setup `.exe` เข้า GitHub Releases อัตโนมัติสมบูรณ์

---

## [1.0.3] - 2026-12-11

### Fixed
- **ระบบวนซ้ำ Media / Playlist (`Loop 3 โหมด`)** — แก้ปัญหาไฟล์ใน Playlist เล่นข้ามไปไฟล์ถัดไปแม้กดเปิด Loop โดยแยกเป็น 3 โหมดชัดเจน:
  - `วนคลิปนี้` (`one`) — วนซ้ำเฉพาะไฟล์ที่กำลังเล่น ไม่ข้ามไปไฟล์ถัดไป
  - `วนทั้ง Playlist` (`all`) — เล่นต่อไฟล์ถัดไปอัตโนมัติและวนกลับไฟล์แรก
  - `ไม่วน` (`off`) — เล่นจบไฟล์แล้วหยุด
- **เปิดซอร์สโค้ดสาธารณะบน GitHub (`SecondScreenDisplayControl`)** พร้อมไฟล์ติดตั้ง Windows `.exe` บน GitHub Releases

---

## [1.0.2] - 2026-12-11

### Changed
- **ย่อส่วนสถานะจอ LED ออนแอร์ และปุ่มเปิด/ปิดจอ LED** ให้เป็นแถบแนวนอนกะทัดรัด ลดการกินพื้นที่หน้าจอควบคุม
- **ปุ่ม Loop บนการ์ด Media Source** — กดเปิด/ปิด Loop ได้โดยตรงจากการ์ด Input Sources และหน้า Inspector โดยไม่ต้องเข้าไปแก้ในหน้าต่างตั้งค่า

---

## [1.0.1] - 2026-12-11

### Added
- **ปรับขนาด Timer Overlay มุมจอ (PiP)** — เพิ่มปุ่ม `- / +` และ Slider ปรับขนาดได้ตั้งแต่ `50%–300%`
- **Drag & Drop ไฟล์สื่อ** — ลากไฟล์วิดีโอหรือรูปภาพมาวางในพื้นที่ Input Sources เพื่อสร้าง Source ใหม่ หรือวางทับบนการ์ด Media เดิมเพื่อเพิ่มเข้า Playlist ทันที
- **Logo แบบไฟล์วิดีโอ** — รองรับไฟล์วิดีโอหมุนวน (`WebM Alpha`, `MP4`, `MOV`) เป็นโลโก้มุมจอ พร้อมตัวเลือก **Screen Blend** สำหรับตัดพื้นหลังสีดำออก

---

## [1.0.0] - 2026-12-11

### Added
- **Dual-Display HDMI Extend Fullscreen**: เปิดจอ LED บนจอที่ 2 แบบไร้ขอบไม่มีขอบขาว ซ่อนเคอร์เซอร์เมาส์อัตโนมัติ พร้อมปรับสัดส่วน `Fit` / `Cover` / `Stretch`
- **5 แหล่งสัญญาณ (Input Sources)**: Media/Playlist, Camera/Capture Card, Window/Screen Capture (พร้อมแก้ปัญหา WGC capture), Single-Instance Interactive Browser (แก้ปัญหา YouTube/Web รีเฟรชและไม่ซิงก์), และ Countdown Timer เต็มจอ
- **หน้าจอควบคุม Obsidian Dark Bento UI**: Multiview Grid, Direct Switch & Studio Mode (`Preview → TAKE`), `Cut` / `Fade`, `Blackout [B]`, `Freeze [F]`
- **DSK Overlays**: ข้อความวิ่ง (Ticker), นาฬิกา, โลโก้มุมจอ และ Timer PiP
- **Audio Follows Video (AFV) & Auto-Save**: เสียงออกเฉพาะจอออนแอร์ บันทึกการตั้งค่าอัตโนมัติ และแพ็กเกจ Windows Portable / Setup `.exe`
