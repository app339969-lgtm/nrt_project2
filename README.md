# NR Mart — สรุปและวิเคราะห์โจทย์การแข่งขันวางแผนงบประมาณปี 2568

เอกสารนี้สรุปและวิเคราะห์โจทย์ **NR Mart** (ส่วน A) เพื่อใช้เป็นคู่มือกลางของทีมในการทำความสะอาดข้อมูล สำรวจข้อมูล สร้างเว็บแดชบอร์ด จัดทำอินโฟกราฟิก สไลด์นำเสนอ และรายงานตรวจสอบคุณภาพข้อมูล 4 มิติ (ระดับชาติ)

> **สถานะปัจจุบัน:** เอกสารนี้จัดทำขึ้นจากการวิเคราะห์โครงสร้างโจทย์และสคีมาข้อมูลก่อนได้รับชุดไฟล์ CSV จริง เมื่อได้รับไฟล์ข้อมูลแล้ว ให้นำผลตัวเลขจริงมาเติมในส่วนรายงาน Before–After และ Insights

---

## 1. ภาพรวมสถานการณ์และเป้าหมาย (Executive Context)

- **องค์กร:** NR Mart ร้านค้าปลีกชุมชน จำนวน **5 สาขา** ใน **3 จังหวัด** ได้แก่ บุรีรัมย์, นครราชสีมา และสุรินทร์
- **เป้าหมายทางธุรกิจ:** ผู้บริหารต้องการเว็บแดชบอร์ดที่ใช้ตัดสินใจวางแผนงบประมาณปี **2568** ได้จริง
- **ขอบเขตเวลาของข้อมูล:** ตัดยอดถึงวันที่ **31 ธันวาคม 2024 เวลา 23:59 น.**
- **ความเสี่ยงหลักของข้อมูล:** ข้อมูลถูกส่งออกมาจากระบบ **POS เก่า 3 ระบบ** ที่นำมารวมกันโดยยังไม่ได้ผ่านการตรวจสอบความถูกต้อง (Data Validation) และมีข้อมูลบางส่วนบันทึกปีเป็น **พ.ศ.**
- **กำหนดส่งงาน:** ภายในเวลา **16:30 น.**

---

## 2. โครงสร้างข้อมูลและความสัมพันธ์ (Data Schema & ERD)

ข้อมูลประกอบด้วยไฟล์ CSV (UTF-8) จำนวน 5 ไฟล์:

| ไฟล์ | คำอธิบาย | คอลัมน์ | Primary Key | Foreign Keys |
| :--- | :--- | :--- | :--- | :--- |
| `orders.csv` | หัวบิล 1 แถวต่อ 1 คำสั่งซื้อ | `order_id`, `order_datetime`, `branch_code`, `customer_id`, `channel`, `payment_method`, `discount_pct` | `order_id` | `branch_code` → `branches`, `customer_id` → `customers` (Nullable สำหรับลูกค้าที่ไม่ใช่สมาชิก) |
| `order_items.csv` | รายการสินค้าในบิล | `line_id`, `order_id`, `product_id`, `qty`, `unit_price` | `line_id` | `order_id` → `orders`, `product_id` → `products` |
| `products.csv` | แคตตาล็อกสินค้า | `product_id`, `product_name`, `category`, `size`, `list_price`, `cost_price` | `product_id` | — |
| `customers.csv` | ข้อมูลสมาชิก | `customer_id`, `gender`, `birth_date`, `province`, `member_tier`, `signup_date`, `phone` | `customer_id` | — |
| `branches.csv` | ข้อมูลสาขา | `branch_code`, `branch_name`, `province`, `open_date`, `floor_area_sqm` | `branch_code` | — |

### แผนภาพความสัมพันธ์ของข้อมูล (ER Diagram)

```mermaid
erDiagram
    branches ||--o{ orders : "branch_code"
    customers ||--o{ orders : "customer_id (nullable)"
    orders ||--|{ order_items : "order_id"
    products ||--o{ order_items : "product_id"

    branches {
        string branch_code PK
        string branch_name
        string province
        date open_date
        float floor_area_sqm
    }
    customers {
        string customer_id PK
        string gender
        date birth_date
        string province
        string member_tier
        date signup_date
        string phone
    }
    orders {
        string order_id PK
        datetime order_datetime
        string branch_code FK
        string customer_id FK
        string channel
        string payment_method
        float discount_pct
    }
    order_items {
        string line_id PK
        string order_id FK
        string product_id FK
        int qty
        float unit_price
    }
    products {
        string product_id PK
        string product_name
        string category
        string size
        float list_price
        float cost_price
    }
```

### สูตรคำนวณมาตรฐานและกฎทางธุรกิจจากฝ่ายไอที

1. **ยอดสุทธิของรายการ (Net Line Sales):**
   $$\text{Net Sales} = \text{qty} \times \text{unit\_price} \times \left(1 - \frac{\text{discount\_pct}}{100}\right)$$
2. **กำไรขั้นต้น (Gross Profit):**
   $$\text{Gross Profit} = \text{Net Sales} - (\text{qty} \times \text{cost\_price})$$
3. **อัตรากำไรขั้นต้น (Gross Margin %):**
   $$\text{Gross Margin (\%)} = \frac{\text{Gross Profit}}{\text{Net Sales}} \times 100$$
4. **ลูกค้าที่ไม่ใช่สมาชิก (Walk-in / Non-member):** จะไม่มี `customer_id` ใน `orders.csv` (ห้ามลบแถวทิ้งเพราะเป็นยอดขายจริง แต่ต้องแยกวิเคราะห์เป็นกลุ่ม `Non-Member / Guest` ในมุมลูกค้า)
5. **รูปแบบปี พ.ศ.:** ระบบเก่าบางระบบบันทึกปีเป็น พ.ศ. (เช่น `2567` แทน `2024`) ต้องแปลงเป็น ค.ศ. (`ปี พ.ศ. - 543`) ให้เป็นมาตรฐานเดียวกันทั้ง `order_datetime`, `birth_date`, `signup_date`, และ `open_date`

---

## 3. แนวทางตรวจสอบและทำความสะอาดข้อมูล 4 มิติ (ภารกิจเพิ่มระดับชาติ)

การรวมข้อมูลจาก POS เก่า 3 ระบบมักเกิดความคลาดเคลื่อนใน 4 มิติต่อไปนี้ ซึ่งต้องตรวจจับ บันทึกตัวเลข **ก่อน–หลัง (Before–After)** และจัดทำขั้นตอนที่ทำซ้ำได้ (Reproducible Script/Pipeline):

| มิติคุณภาพข้อมูล | สิ่งที่ต้องตรวจสอบในชุดข้อมูล NR Mart | แนวทางจัดการ (Cleaning Rule) |
| :--- | :--- | :--- |
| **1. Completeness**<br>(ความครบถ้วน) | • ค่าว่าง (`NULL` / Empty) ในคอลัมน์บังคับ (`order_id`, `order_datetime`, `branch_code`, `product_id`, `qty`, `unit_price`, `cost_price`)<br>• ค่าว่างใน `customer_id` ของ `orders.csv` (แยกให้ออกว่าเป็น Non-member หรือข้อมูลขาด)<br>• ข้อมูลโปรไฟล์สมาชิกที่ไม่ครบ (`gender`, `birth_date`, `phone`) | • แทนค่าว่าง `customer_id` ด้วยป้ายกำกับ `GUEST` / `Non-Member` สำหรับการวิเคราะห์ลูกค้า<br>• ตรวจสอบและ Flag แถวที่ขาดคอลัมน์การเงินหรือคอลัมน์เชื่อมโยงหลัก |
| **2. Accuracy**<br>(ความถูกต้อง) | • ปี พ.ศ. ปน ค.ศ. ในคอลัมน์วันที่ (`order_datetime`, `birth_date`, `signup_date`, `open_date`)<br>• วันที่เกิน Cutoff (`> 2024-12-31 23:59:59`) หรือวันที่ผิดปกติ (เช่น อายุสมาชิกติดลบ/เกิน 100 ปี)<br>• ค่าติดลบหรือเป็นศูนย์ผิดปกติใน `qty`, `unit_price`, `cost_price`, `list_price`, `floor_area_sqm`<br>• `discount_pct` อยู่นอกช่วง `0–100`<br>• ค่า `unit_price` ต่ำกว่า `cost_price` หรือต่างจาก `list_price` ผิดปกติ | • แปลงปี พ.ศ. เป็น ค.ศ. (`- 543`) อย่างมีเงื่อนไข (เช่น ปี >= 2400)<br>• กรองหรือแยกแถวที่เกินวัน Cutoff ออกจากการสรุปยอดปี 2024 พร้อมรายงานจำนวนที่ตัดออก<br>• ตรวจสอบบิลคืนสินค้า (ถ้า `qty < 0`) เทียบกับบิลปกติ เพื่อตัดสินใจแยก Return/Refund หรือแก้ไข Outlier |
| **3. Consistency**<br>(ความสอดคล้อง) | • ค่าซ้ำ (Duplicate PK) ใน `order_id`, `line_id`, `product_id`, `customer_id`, `branch_code` หรือแถวซ้ำจากการรวม POS 3 ระบบ<br>• การสะกดค่า Category/Text ไม่เหมือนกันข้าม 3 ระบบ เช่น `channel` (`POS` vs `หน้าร้าน` vs `In-store`), `payment_method`, `province` (มีคำนำหน้า `จ.` หรือช่องว่าง), `gender`, `member_tier`<br>• **Referential Integrity:** `order_id` ใน `order_items` ไม่มีใน `orders`, `product_id` ไม่มีใน `products`, `customer_id` ไม่พบใน `customers`, `branch_code` ไม่พบใน `branches` | • Deduplicate โดยเก็บระเบียนที่สมบูรณ์/ล่าสุดไว้ และนับจำนวนซ้ำที่ตัดออก<br>• ทำ Standardization / Mapping Table ให้ `channel`, `payment_method`, `province`, `gender`, `member_tier` เป็นมาตรฐานเดียว<br>• ตรวจสอบ Orphan Records ทั้ง 4 คู่ FK และรายงานผลกระทบต่อยอดขาย |
| **4. Timeliness**<br>(ความทันสมัย/ลำดับเวลา) | • ข้อมูลครอบคลุมช่วงเวลาถึง `2024-12-31 23:59` ครบทุกสาขาหรือไม่ (มีสาขาใดข้อมูลขาดช่วงบางเดือนจากปัญหา POS หรือไม่)<br>• ลำดับเวลาขัดแย้งกัน: `order_datetime < open_date` ของสาขานั้น หรือ `order_datetime < signup_date` ของสมาชิก | • สร้างกราฟ/ตารางตรวจความต่อเนื่องรายวัน-รายเดือนแยกตามสาขา เพื่อหา Missing Periods<br>• Flag รายการที่มี timestamp ขัดแย้งกับวันเปิดสาขาหรือวันสมัครสมาชิก |

### ข้อเสนอแนะเชิงป้องกันต่อฝ่ายไอที (แนวทางสำหรับรายงานระดับชาติ)
1. **Master Data & Validation at Source:** บังคับใช้ Dropdown/Lookup Table สำหรับ `channel`, `payment_method`, `province`, `member_tier` และ `branch_code` ใน POS ทุกเครื่อง
2. **ISO-8601 Datetime Standard:** บังคับบันทึกวันที่เป็น ค.ศ. รูปแบบมาตรฐาน `YYYY-MM-DD HH:MM:SS` (UTC+7) แทน พ.ศ. เพื่อลดความผิดพลาดเมื่อรวมระบบ
3. **Database Constraints & ETL Gate:** กำหนด Unique Key และ Foreign Key Constraint พร้อม Automated Data Quality Check ก่อนรวมข้อมูลจาก POS 3 ระบบเข้า Data Warehouse

---

## 4. แผนวิเคราะห์ตอบ 5 คำถามผู้บริหาร (Analytical Playbook)

| คำถามผู้บริหาร | ตารางและคอลัมน์หลักที่ใช้ | ตัวชี้วัดหลัก (KPIs) | มุมมอง/กราฟที่แนะนำ | ข้อควรระวังในการวิเคราะห์ |
| :--- | :--- | :--- | :--- | :--- |
| **1. สาขาใดสร้างยอดขายและกำไรขั้นต้นได้ดีที่สุด และสาขาใดควรปรับปรุง เพราะอะไร** | `orders`, `order_items`, `products`, `branches` (`branch_code`, `branch_name`, `province`, `open_date`, `floor_area_sqm`) | • Total Net Sales<br>• Gross Profit & Gross Margin %<br>• จำนวนบิล & Basket Size (AOV)<br>• Sales per sqm (`ยอดขาย / floor_area_sqm`) | • Bar Chart เปรียบเทียบยอดขาย + กำไรขั้นต้นรายสาขา<br>• Scatter Plot: ยอดขาย vs Margin % หรือ พื้นที่ (`floor_area_sqm`) vs ยอดขายต่อ ตร.ม. | สาขาที่เปิดใหม่ระหว่างปี (`open_date`) จะมียอดรวมทั้งปีต่ำกว่าสาขาเก่า จึงควรเทียบ **ยอดขายเฉลี่ยต่อวัน/ต่อเดือนที่เปิดทำการ** และ **ยอดขายต่อ ตร.ม.** ประกอบด้วย |
| **2. ยอดขายมีฤดูกาลหรือช่วงพีกเมื่อใด และหมวดสินค้าใดขึ้นลงตามฤดูกาล** | `orders` (`order_datetime`), `order_items`, `products` (`category`, `size`) | • ยอดขายรายเดือน / รายสัปดาห์ / รายวันในสัปดาห์ / รายชั่วโมง<br>• MoM Growth %<br>• Share of Category by Month | • Line Chart แนวโน้มยอดขายรวมรายเดือน + Peak Annotations<br>• Heatmap (เดือน × หมวดสินค้า หรือ วัน × ชั่วโมง) | ต้องแปลงปี พ.ศ. และตัดข้อมูลหลัง Cutoff (`31 ธ.ค. 2024`) ให้เรียบร้อยก่อนพล็อต Time Series ไม่เช่นนั้นกราฟจะมีช่วงเวลาหลอก (เช่น ปี 2567) |
| **3. นโยบายส่วนลดคุ้มค่าหรือไม่** | `orders` (`discount_pct`), `order_items`, `products` (`list_price`, `cost_price`) | • อัตราส่วนบิลที่มีส่วนลด vs ไม่มีส่วนลด<br>• AOV และจำนวนชิ้นต่อบิลแยกตามช่วง `discount_pct`<br>• **Gross Margin % และ Gross Profit ต่อบิล** แยกตามระดับส่วนลด | • Grouped Bar / Dual-axis Chart: ระดับส่วนลด (`0%`, `1-5%`, `6-10%`, `>10%`) เทียบกับ AOV และ Gross Profit<br>• ตารางสินค้าที่ให้ส่วนลดแล้วขาดทุน (`Net Sales < Cost`) | ส่วนลดช่วยเพิ่มยอดขาย (Top-line) ได้ แต่อาจกัดกร่อนกำไรขั้นต้น (Bottom-line) ต้องตรวจดูว่ามีช่วงส่วนลดที่ทำให้ **กำไรขั้นต้นติดลบ** หรือเพิ่มปริมาณซื้อไม่คุ้มส่วนลดหรือไม่ |
| **4. ช่องทางขาย (หน้าร้าน / Online / LINE) เปลี่ยนไปอย่างไรตลอดปี** | `orders` (`channel`, `order_datetime`, `payment_method`, `branch_code`), `order_items` | • ยอดขายและจำนวนออเดอร์รายเดือนแยกตาม `channel`<br>• Channel Mix (%) ต้นปีเทียบปลายปี<br>• AOV และ Gross Margin % แยกตามช่องทาง | • 100% Stacked Area/Bar Chart แสดงสัดส่วน Channel Mix รายเดือน<br>• Line Chart ยอดขายแยกตาม 3 ช่องทางตลอดปี | ต้อง Normalize ชื่อช่องทางจาก POS 3 ระบบให้เป็น 3 กลุ่มหลัก (`หน้าร้าน`, `Online`, `LINE`) อย่างแม่นยำก่อนคำนวณสัดส่วน |
| **5. ลูกค้ากลุ่มใดควรลงทุนทำการตลาดเพิ่ม** | `customers` (`member_tier`, `gender`, `birth_date`, `province`, `signup_date`), `orders`, `order_items` | • RFM Metrics (Recency, Frequency, Monetary)<br>• ยอดขายและกำไรขั้นต้นแยกตาม `member_tier`, ช่วงอายุ, จังหวัด<br>• สัดส่วนยอดขาย Member vs Non-Member (`GUEST`) | • RFM Segmentation Matrix / Bubble Chart<br>• Bar Chart เปรียบเทียบ LTV / AOV / Frequency ตาม `member_tier` และกลุ่มอายุ | ลูกค้าที่ไม่ใช่สมาชิก (`customer_id` ว่าง) อาจมีสัดส่วนยอดขายสูง ซึ่งเป็นโอกาสในการทำแคมเปญ **Convert Walk-in เป็นสมาชิก** ควบคู่กับการรักษากลุ่ม Tier สูง |

---

## 5. สรุปภารกิจที่ต้องส่งภายใน 16:30 น. (Deliverables Checklist)

- [ ] **ภารกิจ 1: การเตรียมข้อมูล (Data Preparation)**
  - ตรวจสอบความครบถ้วน ชนิดข้อมูล หน่วย ค่าซ้ำ และความสัมพันธ์ข้ามตาราง
  - ทำความสะอาดข้อมูล จัดการค่าว่างและค่าผิดปกติ พร้อม **รายงานเปรียบเทียบก่อน–หลัง (Before–After)**
  - จัดทำ **Data Dictionary** ของทุกตารางและคอลัมน์หลังทำความสะอาด
  - บันทึกขั้นตอนที่ทำซ้ำได้ (Reproducible Script / Notebook)
- [ ] **ภารกิจ 2: การสำรวจข้อมูล (EDA)**
  - สถิติเชิงพรรณนา การกระจาย แนวโน้มตามเวลา ความสัมพันธ์ระหว่างตัวแปร และการเปรียบเทียบข้ามกลุ่ม
  - สรุป **Insight 3–5 ข้อ** พร้อมตัวเลขอ้างอิงที่ตรวจสอบได้และระบุ **ข้อจำกัดของข้อมูล**
- [ ] **ภารกิจ 3: เว็บไซต์นำเสนอข้อมูล (Online Web Dashboard)**
  - เผยแพร่ออนไลน์พร้อมใช้งานจริง (มี URL, บัญชีทดสอบถ้ามีระบบล็อกอิน, และ Quick Guide ให้กรรมการ)
  - หน้าแรกแสดงภาพรวม KPI และสามารถเจาะลึก (Drill-down) ได้
  - รองรับตัวกรอง (Filter), ค้นหา (Search), และส่งออกข้อมูล (Export CSV/Excel)
  - มีสถานะ UI ครบ: `Loading` (กำลังโหลด), `Empty` (ไม่มีข้อมูล), และ `Error` (ผิดพลาด)
- [ ] **ภารกิจ 4: อินโฟกราฟิกคู่มือการใช้งาน** ขนาด **1 หน้า** (อ่านเข้าใจง่ายสำหรับผู้บริหาร/กรรมการ)
- [ ] **ภารกิจ 5: สไลด์นำเสนอ 10 นาที** โครงสร้าง: **ปัญหา → วิธีทำ → ข้อค้นพบ → ข้อเสนอแนะ**
- [ ] **ภารกิจเพิ่ม (ระดับชาติ): รายงานคุณภาพข้อมูล 4 มิติ** (`Completeness`, `Accuracy`, `Consistency`, `Timeliness`) พร้อมตัวเลขเชิงปริมาณและข้อเสนอแนะต่อฝ่ายไอทีเพื่อป้องกันปัญหาซ้ำ

---

## 6. สถาปัตยกรรมและสเปกเว็บแดชบอร์ด (Web Dashboard Blueprint)

```mermaid
flowchart TD
    A["หน้าแรก: Executive KPI Overview<br/>(ยอดขายสุทธิ, กำไรขั้นต้น, Margin %, จำนวนบิล, AOV)"] --> B["Global Filters<br/>(ช่วงเวลา, สาขา, จังหวัด, ช่องทาง, หมวดสินค้า, กลุ่มลูกค้า)"]
    A --> C["Search & Export<br/>(ค้นหาสินค้า/สาขา/บิล + Export CSV)"]
    A --> D["UI States<br/>(Loading Skeleton / Empty State / Error Boundary)"]

    A --> E["Drill-down 1: ประสิทธิภาพสาขา (5 สาขา)"]
    A --> F["Drill-down 2: ฤดูกาลและหมวดสินค้า"]
    A --> G["Drill-down 3: นโยบายส่วนลดและความคุ้มค่า"]
    A --> H["Drill-down 4: ช่องทางขาย (หน้าร้าน / Online / LINE)"]
    A --> I["Drill-down 5: กลุ่มลูกค้า (RFM / Tier / Non-Member)"]
```

### ข้อกำหนดการใช้งานสำหรับกรรมการ
- **URL ออนไลน์:** ระบุลิงก์ที่เข้าใช้งานได้จริงโดยไม่ติดสิทธิ์เข้าถึง
- **บัญชีทดสอบ (Demo Credentials):** หากมีหน้า Login ให้ระบุ Username/Password หรือเปิดโหมด Public Demo ได้ทันที
- **Quick Guide:** แถบช่วยเหลือหรือหน้าต่างแนะนำการใช้งานสั้นๆ ภายในเว็บ (สอดคล้องกับอินโฟกราฟิก 1 หน้า)

---

## 7. แผนบริหารเวลาแข่งขัน (Timeline Plan ถึง 16:30 น.)

| ช่วงเวลา (แนะนำ) | เฟสงาน | กิจกรรมหลัก | ผลลัพธ์ที่ได้ |
| :--- | :--- | :--- | :--- |
| **เฟส 1 (ช่วงต้น)** | Data Audit & Cleaning | โหลด CSV ทั้ง 5 ไฟล์, ตรวจ 4 มิติ, แปลง พ.ศ.→ค.ศ., ทำ Clean Dataset + Data Dictionary | Clean CSV/Parquet, Before–After Metrics, Data Quality Report |
| **เฟส 2 (ช่วงกลางต้น)** | Exploratory Data Analysis | รันสถิติตอบ 5 คำถามผู้บริหาร, สกัด 3–5 Insights พร้อมตัวเลขยืนยัน | Summary Tables & Charts, Key Insights |
| **เฟส 3 (ช่วงกลาง)** | Web Dashboard Build | พัฒนาหน้า Overview + Drill-down 5 มุมมอง + Filter/Search/Export + Loading/Empty/Error States | เว็บแดชบอร์ดพร้อม Deploy ออนไลน์ |
| **เฟส 4 (ช่วงบ่าย)** | Infographic & Presentation | ทำอินโฟกราฟิกคู่มือ 1 หน้า + สไลด์ 10 นาที (ปัญหา→วิธีทำ→ข้อค้นพบ→ข้อเสนอแนะ) | ไฟล์ Infographic + Slide Deck |
| **เฟส 5 (ก่อน 16:30 น.)** | QA, Deploy & Rehearsal | ทดสอบ URL จริง, ตรวจตัวเลขในเว็บให้ตรงกับสไลด์และรายงาน, ซ้อมนำเสนอ 10 นาที | พร้อมส่งครบทุกภารกิจก่อน 16:30 น. |
