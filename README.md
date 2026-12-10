# NR Mart — โครงการวิเคราะห์ข้อมูลและวางแผนงบประมาณปี 2568

คลังข้อมูล สคริปต์ทำความสะอาด และรายงานสรุปผลการวิเคราะห์สำหรับทีมแข่งขัน **NR Mart** (5 สาขาในบุรีรัมย์ นครราชสีมา และสุรินทร์)

---

## สารบัญเอกสาร (Documentation Index)

| เอกสาร | รายละเอียด |
| :--- | :--- |
| [01_data_quality_report.md](docs/01_data_quality_report.md) | **รายงานตรวจสอบคุณภาพข้อมูล 4 มิติ (ระดับชาติ)** — Completeness, Accuracy, Consistency, Timeliness พร้อมตัวเลข Before–After และข้อเสนอแนะต่อฝ่ายไอที |
| [02_data_dictionary.md](docs/02_data_dictionary.md) | **Data Dictionary** — คำอธิบายคอลัมน์ ชนิดข้อมูล หน่วย และกฎการทำความสะอาดทั้ง 5 ตาราง |
| [03_eda_executive_summary.md](docs/03_eda_executive_summary.md) | **รายงาน EDA และคำตอบผู้บริหาร 5 ข้อ** — KPIs, สาขา, ฤดูกาล, ส่วนลด, ช่องทางขาย, ลูกค้า และ 5 Key Insights |
| [04_web_guide_infographic_slides.md](docs/04_web_guide_infographic_slides.md) | **คู่มือเว็บ อินโฟกราฟิก 1 หน้า และโครงสไลด์ 10 นาที** — บัญชีทดสอบ, โครงอินโฟกราฟิก, สคริปต์สไลด์ตามเกณฑ์รายการที่ 59 |
| [05_user_manual.md](docs/05_user_manual.md) | **คู่มือการใช้งานระบบฉบับย่อ (User Manual)** — ใช้คู่กับ [infographic.html](infographic.html) (อินโฟกราฟิก 1 หน้า A4 พิมพ์เป็น PDF ได้) |
| [06_presentation_script.md](docs/06_presentation_script.md) | **สคริปต์นำเสนอ 10 นาที (2 คน) และคลัง Q&A** — ใช้คู่กับ [presentation.html](presentation.html) (สไลด์เว็บ 16:9 พรีเซนต์ได้ทันที) |

---

## สรุปตัวเลขสำคัญจากข้อมูลจริง (ปี 2024 หลังทำความสะอาด)

- **จำนวนบิลที่สมบูรณ์:** 6,893 บิล (20,905 รายการสินค้า, 54,005 ชิ้น)
- **ยอดขายสุทธิรวม:** **2,317,935.95 บาท**
- **กำไรขั้นต้นรวม:** **733,214.50 บาท** (Gross Margin **31.63%**)
- **ยอดซื้อเฉลี่ยต่อบิล (AOV):** **336.27 บาท**
- **สาขาทำกำไรสูงสุด:** B04 เมืองนครราชสีมา (667,894.00 บาท, Margin 37.40%) | **ควรปรับปรุง:** B03 ประโคนชัย (Margin 19.88%)
- **ส่วนลดที่คุ้มค่าที่สุด:** **5%** (AOV 402.97 บาท, กำไร/บิล 152.39 บาท) | ส่วนลด **15%–20%** ทำให้ขาดทุน 220 รายการ
- **ช่องทางเติบโตสูงสุด:** **LINE** เติบโตจาก 2.02% (ม.ค.) เป็น **34.66%** (พ.ย.)

---

## โครงสร้างโปรเจกต์ (Project Structure)

```text
C:\ap2\
├── index.html                # เว็บแดชบอร์ดผู้บริหาร (Overview → Detail + Login + Quick Guide)
├── styles.css                # ธีม Executive Modern Light (คอนทราสต์สูง + Print/PDF)
├── app.js                    # Interactive Filter Engine + Chart.js + CSV Export + UI States
├── vercel.json               # Config สำหรับ Deploy ออนไลน์บน Vercel
├── data\
│   ├── raw\                  # ไฟล์ CSV ดิบต้นฉบับทั้ง 5 ไฟล์
│   └── clean\                # ไฟล์ CSV สะอาด + analysis_results.json + dashboard_bundle.json
├── scripts\
│   └── clean_and_analyze.py  # สคริปต์ Python ทำซ้ำได้ (Audit + Clean + EDA)
├── docs\
│   ├── 01_data_quality_report.md
│   ├── 02_data_dictionary.md
│   └── 03_eda_executive_summary.md
└── README.md
```

### บัญชีทดสอบสำหรับกรรมการ (Demo Credentials)
- **Username:** `judge`
- **Password:** `nrmart2024` (หรือกดปุ่ม **"เข้าสู่ระบบด้วยบัญชีทดสอบทันที"** บนหน้าแรก)

### วิธีรันและ Deploy
1. **Deploy บน Vercel (ออนไลน์):** เชื่อมต่อ repository `https://github.com/app339969-lgtm/nrt_project2.git` กับ Vercel (Framework Preset: `Other`, ไม่ต้องตั้ง Build Command)
2. **รันบนเครื่อง (แผนสำรองออฟไลน์):**
   ```powershell
   python -m http.server 8080
   ```
   แล้วเปิดเบราว์เซอร์ไปที่ `http://localhost:8080`
3. **รันสคริปต์ทำความสะอาดข้อมูลซ้ำ:**
   ```powershell
   python scripts/clean_and_analyze.py
   ```
