# Data and method

CityMETER · Sport Stores รุ่น 0.3.6 · ชุดข้อมูล Sport Stores Thailand · แหล่ง ชีตวิจัย CityMETER (`research.TH.sport` แท็บ `02_STORES`) · อ่านชีต 26 ธ.ค. 2569 · ตรวจรายการระหว่าง 3 พ.ย. 2569 · ขอบเขต ทั้งประเทศ จังหวัด เขต/อำเภอ แขวง/ตำบล และย่านตามทะเบียนย่านกลาง CityMETER

ไฟล์ส่งออกของชีตวิจัยอยู่นอก repo (SHA-256 `197d4edce890a407e4398ead6918f29ea7e28fe3ce562d0655d20d3d8df38b36` · 1,099 แถว) หน้าเว็บอ่านเฉพาะช่องที่ต้องใช้ ไม่มีเบอร์โทร ที่อยู่ หรือชื่อบุคคล

## 1. วิธีนับ

- หนึ่งรายการ = หนึ่งแถวของแท็บ `02_STORES` (รหัสไม่ซ้ำ) หน่วยของหน้านี้คือ **รายการในทะเบียนวิจัย** ไม่ใช่จำนวนร้านทั้งหมดในไทย
- หน้าเว็บแสดงครบ **1,099 รายการ** ตามที่เจ้าของขอ รวมรายการที่ชีตยังตรวจไม่เสร็จและตำแหน่งที่ยังไม่ยืนยัน ทุกรายการบอกสถานะและเหตุผล
- **719 รายการผ่านเกณฑ์นับของชีต**: นับหนึ่งรายการต่อสาขาหรือจุดขายของแบรนด์และร้านกีฬาในรายชื่อวิจัย ตามรายชื่อที่แบรนด์ ผู้ค้าปลีก หรือศูนย์การค้าเผยแพร่ ที่ระบุจังหวัดได้ ไม่รวมรายการที่รอยืนยันว่าเป็นร้านหรือเคาน์เตอร์
- อีก 380 รายการรอตรวจหรือไม่นับตามเกณฑ์นั้น เลือกดูแยกตามเหตุผลได้จากตัวกรอง “สถานะรายการ”

| เหตุที่รอตรวจหรือไม่นับ | จำนวน |
|---|---|
| ทะเบียนวิจัยพักไว้รอตรวจ | 371 |
| ทะเบียนวิจัยยังไม่นับ | 9 |

- ยอดของพื้นที่ สีบนแผนที่ และข้อค้นพบแรกใช้ทุกรายการ ยกเว้นรายการซ้ำและส่วนย่อยของสถานที่ที่มีรายการหลักอยู่แล้ว (9 รายการ) ซึ่งแสดงไว้ข้างรายการหลักแต่ไม่รวมในยอด เพราะจะนับสถานที่เดียวกันซ้ำ
- 11 รายการยังไม่ระบุจังหวัด อยู่ในยอดรวมและตาราง ไม่อยู่ในยอดของจังหวัดใด
- **แบรนด์** = รหัสแบรนด์ของทะเบียนวิจัยที่ไม่ซ้ำ (190 แบรนด์ · 53 แบรนด์มีรายการที่ผ่านเกณฑ์นับ) รหัสเดียวกันที่ทะเบียนเขียนชื่อไว้มากกว่าหนึ่งแบบ เช่น ชื่อเต็มกับชื่อย่อ แสดงด้วยชื่อที่มีรายการมากที่สุดจึงนับครั้งเดียว ร้านที่แหล่งไม่ระบุแบรนด์นับเป็นหนึ่งแบรนด์ตามชื่อร้านของตัวเอง
- **เมื่อตัวกรองเหลือแบรนด์เดียว** ป้าย สี ชื่อคำอธิบายสี อันดับ และข้อค้นพบแรกเปลี่ยนจากจำนวนแบรนด์เป็นจำนวนสาขาของแบรนด์นั้น ตามที่เจ้าของขอ เพราะจำนวนแบรนด์จะเป็น 1 ทุกพื้นที่ แบรนด์ที่มีไม่ถึง 3 สาขาแสดงเป็นรายชื่อ ไม่สรุปเป็นสัดส่วน
- พื้นที่ที่ไม่พบรายการในตัวกรองไม่มีป้ายบนแผนที่ แต่ยังมีสีศูนย์ เส้นขอบ ช่องศูนย์ในคำอธิบายสี และชื่ออยู่ในแผง
- **ข้อค้นพบแรก** ของแต่ละหน้าบอกว่ารายการหรือแบรนด์กระจุกอยู่ที่ใด: ทั้งประเทศใช้ 3 ย่านที่มีแบรนด์มากที่สุด แต่ถ้า 3 ย่านนั้นมีไม่ถึง 25% ของแบรนด์ ใช้ 3 จังหวัดที่มีรายการมากที่สุดแทน (สีและป้ายจังหวัดนับรายการตาม) · จังหวัดใช้เขต/อำเภอ · เขต/อำเภอใช้แขวง/ตำบล ไม่ตัดกลางกลุ่มที่เท่ากัน ต่ำกว่า 10 รายการบอกเป็นจำนวน ไม่บอกเป็นร้อยละ
- สัดส่วนของคนในทะเบียนที่วางเทียบ มาจากชุดบริบทของพื้นที่ (ข้อ 10) เดือนล่าสุดที่วัดได้ครบทุกพื้นที่ที่เทียบ
- ค่าที่ไม่มีคือยังไม่มีข้อมูล ไม่ใช่ศูนย์

## 2. กลุ่มร้าน

จัดจากค่าที่ทะเบียนวิจัยบันทึกเอง (`scripts/dataset.json` ช่อง `segments`) ไม่ได้ตีความเพิ่ม จำนวนด้านล่างไม่รวมรายการซ้ำและส่วนย่อย

| กลุ่ม | รายการ |
|---|---|
| ร้านเฉพาะกีฬา (กอล์ฟ ฟุตบอล แร็กเกต บาสเกตบอล) | 152 |
| วิ่งและเทรล | 168 |
| เอาต์ดอร์ | 75 |
| ร้านกีฬาหลายแบรนด์ | 324 |
| ร้านของแบรนด์กีฬา | 371 |
| ร้านกีฬาอื่น | 0 |

## 3. แหล่งของรายการ

| ชนิดแหล่ง | รายการ |
|---|---|
| แหล่งทางการของแบรนด์หรือผู้ให้บริการ | 1,067 |
| รายชื่อร้านของศูนย์การค้า | 16 |
| รายชื่อร้านค้าของพันธมิตร | 11 |
| รายชื่อตัวแทนของผู้ผลิต | 5 |

- รายการที่ทะเบียนวิจัยมีลิงก์สาธารณะแสดงลิงก์ในตารางและในแผงรายละเอียด การที่แหล่งยังระบุรายการ ณ วันที่ตรวจไม่ใช่การลงพื้นที่ หน้าเว็บจึงไม่เรียกรายการใดว่าเปิดอยู่
- ลิงก์ที่ตัวที่อยู่ของหน้ามีเบอร์โทรศัพท์ อีเมล บัญชี LINE หรือบัญชีผู้ใช้ ไม่เผยแพร่ หน้าเว็บแสดงเพียงชื่อเว็บไซต์และเหตุผล รุ่นนี้มี 5 ลิงก์ (รหัสรายการและชื่อเว็บไซต์อยู่ใน `data/build-report.json` ช่อง `sourceLinksWithheld`)

| ลิงก์ที่ไม่แสดง เพราะที่อยู่ของหน้ามี | จำนวน |
|---|---|
| บัญชีหรือหน้า LINE | 5 |

## 4. พิกัด

| จุดที่ใช้ | รายการ | ความหมาย |
|---|---|---|
| จุดของรายการ | 385 | จุดที่ทะเบียนวิจัยเลือกให้รายการจากแหล่งของมัน ยังไม่ได้ลงพื้นที่ ไม่ใช่ทางเข้าร้าน |
| จุดอ้างอิงของสถานที่ที่ตั้ง | 0 | จุดที่ทะเบียนวิจัยบันทึกให้ศูนย์ อาคาร หรือสถานที่ที่รายการตั้งอยู่ ไม่ใช่หน้าร้าน |
| จุดอ้างอิงของสถานที่ในทะเบียนสถานที่ค้าปลีก CityMETER | 350 | ใช้เมื่อรายการระบุสถานที่และทะเบียนวิจัยยืนยันการเชื่อม อยู่จังหวัดเดียวกัน ไม่ใช่ตำแหน่งร้าน |
| ตำแหน่งยังไม่ยืนยัน | 0 | จุดที่ทะเบียนวิจัยบันทึกไว้แต่ยังไม่ได้เลือกหรือตรวจ แสดงเป็นหมุดกลวงพร้อมคำว่า “ตำแหน่งยังไม่ยืนยัน” และไม่ใช้บอกจังหวัด |
| ยังไม่มีจุด | 364 | อยู่ในตารางและในยอดของจังหวัดเมื่อรู้จังหวัด ไม่อยู่ในย่านใด |

- ชนิดของจุดอ่านจากคำของทะเบียนวิจัยที่ `scripts/dataset.json` ช่อง `point` ระบุไว้ทีละคำ จุดที่ทะเบียนวิจัยพักไว้ ปฏิเสธ หรือบันทึกว่าขัดกับที่อยู่ ไม่แสดง (9 รายการ)
- จุดต้องอยู่ในจังหวัดของรายการ: จุดที่อยู่นอกทุกจังหวัดเกินราว 5 กม. ไม่แสดง (0 รายการ) และจุดที่ตกคนละจังหวัดเกินราว 2 กม. จากเส้นจังหวัดไม่แสดง (1 รายการ) รายการเหล่านี้ยังนับตามจังหวัดของตัวเอง
- ค่าของทะเบียนวิจัยที่อ่านเป็นจุดแต่ละชนิดอยู่ใน `data/build-report.json` (`counts.geometry:*`)

## 5. สถานที่

- สถานที่ผูกด้วยรหัสเท่านั้น: รหัสสถานที่ค้าปลีกของ CityMETER (ชุดเดียวกับเดโม Shopping Center) หรือรหัสศูนย์การค้าของ CityMETER ไม่จับคู่ด้วยชื่อหรือระยะ ใช้เฉพาะแถวที่ทะเบียนวิจัยบันทึกว่ายืนยันการเชื่อมแล้ว รหัสที่ยังเป็นเพียงตัวเลือกไม่ใช้
- 559 รายการผูกกับสถานที่แล้ว (ผ่านเกณฑ์นับ 432 รายการ) ในจำนวนนี้ 69 รายการยืนยันโดยการตรวจของ CityMETER กับหน้าทางการของแบรนด์หรือของศูนย์ที่ระบุชื่อศูนย์นั้น
- ในนั้น 2 รายการผูกเมื่อ 26 ธ.ค. 2569 เพราะชื่อสาขาตามแหล่งเขียนชื่อศูนย์ไว้แห่งเดียว และจุดของสาขาอยู่ไม่เกิน 1 กม. จากศูนย์ หรือร้านแบรนด์อื่นอย่างน้อยสองร้านยืนยันตำแหน่งศูนย์ จุดเดิมยังเก็บไว้ในทะเบียนวิจัย
- รายการที่ยังไม่ผูกแสดงว่า “ยังไม่ผูกกับศูนย์หรือสถานที่” คือยังไม่มีการยืนยัน ไม่ได้แปลว่าร้านตั้งอยู่นอกศูนย์
- รายการที่ผูกกับสถานที่แล้วแต่ไม่มีจุดของตัวเองที่ใช้ได้ ใช้จุดอ้างอิงของสถานที่ (350 รายการ) และหน้าเว็บบอกไว้ว่าเป็นจุดอ้างอิง
- รายการที่ผูกกับศูนย์แต่จุดของตัวเองห่างจากศูนย์เกิน 1 กม. วาดที่จุดอ้างอิงของศูนย์ เพราะร้านในศูนย์อยู่ไกลกว่านั้นไม่ได้ (13 รายการ รายชื่ออยู่ใน `data/build-report.json` ช่อง `venueLinks.ownPointFarFromTheVenue`)
- 5 รายการมีรหัสรายการเดียวกับในทะเบียนวิจัย Apparel ซึ่งยืนยันศูนย์แล้ว จึงใช้ศูนย์เดียวกัน (ช่อง `venueLinks.fromTheRegisterThatSharesTheOutlet`)
- 120 สถานที่มีรายการของชุดนี้ · รูปอาคาร 106 รูปมาจากที่ครอบครัวเดโมเผยแพร่แล้ว (OpenStreetMap, ODbL) อาคารคืออาคารที่ตั้ง ไม่ใช่ห้องของร้าน

### อาคาร 3 มิติของศูนย์ทั้งไซต์

- เมื่อรายการที่ดูอยู่ตั้งในศูนย์ แผนที่แสดงอาคารทุกหลังของศูนย์นั้น ไม่ใช่เฉพาะหลังที่จุดของร้านตกอยู่
- จุดไซต์มาจาก CityMETER · Shopping Center (`data/venue-sites.json` · 394 ไซต์ · ตรวจระหว่าง 6 พ.ย. 2569 – 16 ธ.ค. 2569) จับกับอาคาร OpenStreetMap ของแผนที่ฐาน และใช้อาคารของ CityMETER เฉพาะที่ OpenStreetMap ไม่มี
- ความสูงเป็นค่าของแผนที่ฐานหรือแบบจำลอง ใช้ดูภาพ ไม่ใช่ค่าที่วัด ตำแหน่งยูนิตของร้านในศูนย์ไม่ได้วาด
- ศูนย์ที่ยังไม่มีไซต์ที่ตรวจแล้วแสดงเฉพาะอาคารที่จุดของศูนย์ตั้งอยู่

### อาคาร 3 มิติของรายการที่มีจุดของตัวเอง

- รายการที่ไม่ได้ผูกกับศูนย์แสดงอาคารที่หมุดตั้งอยู่ (ยอมให้หมุดอยู่นอกผนังได้ไม่เกิน 3 ม.) ถ้าใต้หมุดไม่มีอาคาร ใช้อาคารที่ใกล้ที่สุดภายใน 25 ม. มีเส้นประรอบอาคารบนพื้น เส้นโยงจากจุดเดิม ระยะ และคำว่า “ยังไม่ยืนยันว่าเป็นหลังนี้” ไกลกว่านั้นบอกว่ายังไม่พบอาคาร ไม่ใช้ชื่อช่วยจับคู่
- หมุดยืนบนหลังคาของอาคารนั้นเฉพาะตอนวาด พิกัดของรายการในตาราง ในแผง และในการนับพื้นที่เป็นค่าเดิม
- ใช้รูปอาคาร OpenStreetMap ของแผนที่ฐานก่อน และอาคารของ CityMETER เฉพาะที่ OpenStreetMap ไม่มี (กติกาเดียวกันทุกเดโม: `js/shell/venue-campus.js`) อาคารที่ใกล้ที่สุดเป็นการอ่านจากตำแหน่ง ไม่ใช่หลักฐานว่าร้านอยู่ในอาคารนั้น
- เมื่อซูมใกล้ แผนที่แสดงอาคารของหมุดบนจอด้วย ไม่เกิน 40 หมุดที่ใกล้กลางจอที่สุด

วัดเมื่อ 26 ธ.ค. 2569 กับรูปอาคารของ CityMETER (V4) ด้วยกติกาเดียวกัน หน้าเว็บจริงใช้ OpenStreetMap ก่อน ผลของแต่ละหมุดจึงต่างจากตารางนี้ได้

| รายการที่มีจุดของตัวเอง 180 รายการ | จำนวน | สัดส่วนของที่วัดได้ |
|---|---|---|
| หมุดตั้งอยู่ในอาคาร | 93 | 54.7% |
| อาคารที่ใกล้ที่สุด ห่างไม่เกิน 5 ม. | 7 | 4.1% |
| อาคารที่ใกล้ที่สุด ห่าง 5–10 ม. | 25 | 14.7% |
| อาคารที่ใกล้ที่สุด ห่าง 10–25 ม. | 11 | 6.5% |
| ไม่พบอาคารภายใน 25 ม. | 34 | 20.0% |
| ยังไม่มีรูปอาคารของ CityMETER ตรงนั้นให้วัด | 10 | — |

## 6. ย่าน

- ย่านคือขอบเขตร่างของทะเบียนย่านกลาง CityMETER ตามที่ CityMETER · Commercial District เผยแพร่ (รายละเอียดใน `docs/NEIGHBORHOOD_METHOD.md`) ไม่ใช่เขตการปกครอง
- รายการอยู่ในย่านเมื่อจุดของรายการอยู่ในขอบเขต (คำนวณตอนสร้างข้อมูล) 342 รายการอยู่ใน 56 ย่าน รายการที่ไม่มีจุดหรืออยู่นอกทุกขอบเขตไม่อยู่ในย่านใด

## 7. จังหวัด

ขอบเขตและชื่อจังหวัดจาก CityMETER (77 จังหวัด) จังหวัดของรายการอ่านตามลำดับนี้ และจดที่มาไว้ในแถวเมื่อไม่ได้มาจากช่องจังหวัด

1. ช่องจังหวัดของทะเบียนวิจัย (ชื่อไทยหรืออังกฤษ ตรงชื่อทางการ ไม่เดาจากตัวสะกดที่ใกล้เคียง) ยกเว้นรายการที่ผูกกับศูนย์ซึ่งอยู่ในจังหวัดที่ติดกัน ใช้จังหวัดของศูนย์
2. จังหวัดของสถานที่ที่ทะเบียนวิจัยผูกรายการไว้ด้วยรหัส
3. จังหวัดที่จุดของรายการตก (ไม่ใช้จุดที่ยังไม่ยืนยัน)
4. จังหวัดที่ที่อยู่ระบุชื่อไว้ตรง ๆ (ไม่เดาจากชื่ออำเภอทั่วไปหรือรหัสไปรษณีย์ รหัสไปรษณีย์ใช้ค้านเท่านั้น)

| จังหวัดของรายการ มาจาก | รายการ |
|---|---|
| ช่องจังหวัดของทะเบียนวิจัย | 933 |
| จังหวัดของสถานที่ที่ผูกด้วยรหัส | 65 |
| จังหวัดที่จุดของรายการตก | 14 |
| จังหวัดที่ที่อยู่ระบุ | 76 |
| ยังไม่ระบุจังหวัด (อยู่ในยอดรวมและตาราง ไม่อยู่ในยอดจังหวัด) | 11 |

### เขต/อำเภอ และแขวง/ตำบล

- เปิดจังหวัดแล้วเห็นเขตหรืออำเภอ เปิดเขตหรืออำเภอแล้วเห็นแขวงหรือตำบล ขอบเขตและชื่อมาจาก CityMETER · Administrative Area (`../administrativearea/data/subdistricts/` 928 เขต/อำเภอ 7,436 แขวง/ตำบล) อ่านทีละจังหวัดเมื่อเปิดจังหวัดนั้น ถ้าไฟล์ไม่มา หน้าเว็บอ่านจังหวัดนั้นตามย่านเหมือนเดิมและบอกไว้
- **เขต/อำเภอ** ใช้ช่องอำเภอของทะเบียนวิจัยเมื่อตรงชื่อทางการของจังหวัดนั้น (ไทยหรืออังกฤษ ไม่เดาจากตัวสะกดที่ใกล้เคียง) ไม่เช่นนั้นใช้เขตหรืออำเภอที่จุดของรายการตก
- **แขวง/ตำบล** ใช้จุดของรายการเท่านั้น ไม่ใช้จุดที่ยังไม่ยืนยัน จุดที่อยู่นอกเส้นไม่เกิน 150 ม. (ท่าเรือ สะพาน เส้นที่ลดรายละเอียด) นับเข้าพื้นที่ที่ใกล้ที่สุด
- จุดที่ตกคนละเขตหรืออำเภอกับที่ทะเบียนระบุ อยู่ในเขตหรืออำเภอตามทะเบียน และนับเป็น “ไม่ระบุแขวง/ตำบล” ไม่ย้ายไปที่อื่น
- หน่วยของระดับนี้คือรายการ (สาขาเมื่อตัวกรองเหลือแบรนด์เดียว) ไม่ใช่แบรนด์ สัดส่วนและจำนวนต่อตารางกิโลเมตรจึงเทียบกันได้ รายการซ้ำและส่วนย่อยไม่รวม
- พื้นที่ที่ไม่มีรายการอ่านว่า “ไม่พบ” เมื่อทุกรายการของระดับบนมีที่อยู่ครบแล้วเท่านั้น ไม่เช่นนั้นแสดงลายเส้น “ยังไม่ทราบ” เพราะรายการที่ยังไม่รู้ที่อยู่อาจอยู่ตรงนั้น
- ขอบเขตใช้นับและดูแผนที่ ไม่ใช่เอกสารแนวเขตทางกฎหมาย

| ในรุ่นนี้ | รายการ |
|---|---|
| ระบุจังหวัดแล้ว | 1,088 |
| รู้เขต/อำเภอ | 731 |
| รู้แขวง/ตำบล | 731 |
| ไม่มีจุดที่ใช้ได้ | 353 |
| จุดอยู่คนละเขต/อำเภอกับที่ทะเบียนระบุ | 0 |
| จุดอยู่นอกขอบเขตของจังหวัด | 4 |

## 8. โลโก้

- โลโก้ในหน้านี้คือเครื่องหมายที่ทะเบียนวิจัยเก็บไว้ให้แต่ละแบรนด์ ใช้ช่วยจำเท่านั้น ชื่อแบรนด์ยังเป็นตัวระบุหลัก เครื่องหมายเป็นของเจ้าของแบรนด์ การเก็บไฟล์มาแสดงไม่ใช่ใบอนุญาตใช้เครื่องหมายการค้าและไม่ได้แปลว่าแบรนด์รับรองหน้านี้
- ใช้ไฟล์กับแบรนด์ใดเมื่อ SHA-256 ของไฟล์ตรงกับค่าที่ทะเบียนวิจัยบันทึกไว้ให้รหัสแบรนด์นั้น ไม่จับคู่ด้วยชื่อ
- มีโลโก้ 148 จาก 190 แบรนด์ในหน้านี้: ของแบรนด์เอง 125 และเครื่องหมายของฝ่ายอื่นที่ทะเบียนวิจัยเก็บไว้แทน 23 ซึ่งบอกไว้ว่าเป็นเครื่องหมายของใคร

| ชนิดของเครื่องหมาย | แบรนด์ |
|---|---|
| เครื่องหมายของแบรนด์เอง | 125 |
| เครื่องหมายร่วมของเครือ | 18 |
| เครื่องหมายของสถานที่แม่ | 5 |

| แบรนด์ที่แสดงชื่ออย่างเดียว เพราะ | แบรนด์ |
|---|---|
| ทะเบียนวิจัยยังไม่มีไฟล์ | 29 |
| ทะเบียนวิจัยยังไม่สรุปว่าเป็นเครื่องหมายของใคร | 12 |
| ภาพในไฟล์มีหมายเลขโทรศัพท์ | 1 |

- ไฟล์ที่ส่งถึงหน้าเว็บย่อสัดส่วนเดิมให้ด้านยาวไม่เกิน 160 พิกเซล ไม่ขยาย ไม่เปลี่ยนสี ไม่วาดใหม่ รหัส SHA-256 ของไฟล์ต้นทางและไฟล์ที่ย่อแล้วอยู่ใน `assets/brand-logos-manifest.json`
- ไฟล์ที่เครื่องหมายเล็กอยู่กลางขอบว่างกว้างแสดงโดยเอาขอบว่างออก เพื่อให้อ่านออก (29 ไฟล์) ตัวเครื่องหมายไม่ถูกตัด กรอบที่แสดงบันทึกไว้ในไฟล์เดียวกันที่ช่อง `shownBox`
- โลโก้สถานที่ 65 จาก 120 แห่งมาจากที่ CityMETER · Shopping Center เผยแพร่ จับคู่ด้วยรหัสสถานที่เท่านั้น

## 9. สี

สเกลจำนวนของ LDS 0.9.7 ครบ 41 ระดับ ตามลำดับของค่าที่อ่านอยู่บนจอ (ย่าน จังหวัด เขต/อำเภอ หรือแขวง/ตำบล) สีเดียวกันทั้งธีมสว่างและมืด ศูนย์คือค่าที่วัดได้ ไม่ใช่ไม่มีข้อมูล ลายเส้นคือยังไม่ทราบ

## 10. บริบทของพื้นที่

- ส่วน “บริบทของพื้นที่” ในภาพรวมแสดง คนอายุ 15–59 ปีในทะเบียน (คน · รายเดือน) ของทั้งประเทศ จังหวัดที่เลือก หรือเขต/อำเภอที่เปิดเมื่อแหล่งมีรายอำเภอ
- แหล่ง: ทะเบียนราษฎร (CityMETER production) อ่านผ่านไฟล์ที่ CityMETER · Administrative Area เผยแพร่ (`../administrativearea/data/trend/population-pack/<CODE>.json`) วันที่อ่านอยู่ในบรรทัดที่มาของหน้า
- เป็นบริบทของพื้นที่ ไม่ใช่จำนวนลูกค้า ไม่ใช่ตัวเลขของร้าน คำบอกทิศทาง (เพิ่มขึ้น ทรงตัว ลดลง) ใช้กติกาของชุดกลาง ไม่มีเส้นประมาณการ
- ชุดข้อมูลนี้ยังไม่มีชุดเวลาของตัวเอง เพราะระเบียนไม่มีวันที่เปิดสาขา

## 11. สิ่งที่ไม่เผยแพร่

เบอร์โทรศัพท์ อีเมล บัญชี LINE ที่อยู่ ชื่อบุคคล หมายเหตุของผู้วิจัย และลิงก์เข้าพื้นที่ทำงานวิจัย ข้อความที่แหล่งเขียนเบอร์โทรหรือที่อยู่ไว้ปนกับชื่อหรือชั้น ตัดส่วนนั้นออก รายการที่ใช้ชื่อบุคคลเป็นชื่อร้านแสดงโดยไม่มีชื่อ (0 รายการในรุ่นนี้)

## 12. ข้อจำกัด

- รายการคือสิ่งที่แหล่งเผยแพร่ ณ วันที่ตรวจ ไม่ใช่การยืนยันว่าเปิดจริง และไม่ใช่สำมะโนของร้านอุปกรณ์กีฬาทั้งประเทศ
- จุดของศูนย์หรือสถานที่เป็นจุดอ้างอิง ไม่ใช่ทางเข้าร้าน
- ห้ามอ่านจำนวนร้านเป็นยอดขาย จำนวนลูกค้า รายได้ หรือความต้องการ
- การเข้าถึงหน้าเว็บของแหล่งได้ ไม่ได้แปลว่ามีสิทธิ์เผยแพร่ซ้ำหรือใช้เชิงพาณิชย์

## 13. สร้างข้อมูลใหม่

```sh
python3 -I scripts/build-data.py --master <ไฟล์ส่งออก xlsx> --master-sha256 <SHA-256 ในใบรับ> \
  --commercialdistrict <clone ของ montri-th/commercialdistrict> --shoppingcenter <clone ของ montri-th/shoppingcenter> \
  --luxury <clone ของ montri-th/luxurybrands> --read-on YYYY-MM-DD
python3 -I scripts/build-brand-logos.py --master <ไฟล์ส่งออก xlsx> --library <โฟลเดอร์ไฟล์โลโก้ ตั้งชื่อด้วย SHA-256> --read-on YYYY-MM-DD
python3 -I scripts/build-venue-logos.py --shoppingcenter <clone ของ montri-th/shoppingcenter> --read-on YYYY-MM-DD
```

ทะเบียนวิจัยชุดนี้เก็บระดับการนับไว้ในคอลัมน์ของตัวเอง ให้ส่งชื่อคอลัมน์ตอนสร้างด้วย `--alias count_level=<คอลัมน์ระดับ> --alias count_level_reason=<คอลัมน์เหตุผล>`

สร้างโลโก้หลังสร้างข้อมูลทุกครั้ง แก้ข้อมูลที่ชีตวิจัยเท่านั้น แล้วส่งออกและสร้างใหม่ ไม่แก้ไฟล์ใน `data/` ด้วยมือ

## Names, links, buildings and people round a point (release 0.3.8)

- **A name typed.** The list under the search box is made in the browser from the data of this page (`js/find.js`) and from the names of provinces, districts and subdistricts of CityMETER · Administrative Area (`data/market/names.json`). A name written another way, on the other keyboard layout or with a word one or two keys off is still found; a guess stands apart under its own heading. A press opens the view the name means, and nothing in the data changes.
- **The building of a pin.** While nothing is open, a close view colours the building each point stands in, else the nearest one within 25 m. Footprints are OpenStreetMap, or CityMETER Building V4 where the unit rules say so. It does not confirm that the place occupies that building. CityMETER’s buildings are waited for 2.5 seconds at most; until they come, or when the service does not answer, OpenStreetMap’s are drawn in their place.
- **Companies behind brands.** `data/brand-groups.json` says which company runs 21 of the brands here, as the research sheet had it on 30 December 2026. Each line keeps the page it came from. Two readers opened the pages, one after the other, and a line stands only where the page says it; no company has confirmed it. A brand without a line has no company named, which does not mean it stands alone.
- **Where this kind of business gathers.** The market section names the neighbourhoods of this kind, what they stand with and the places that look the same and have none, from `data/market/zones/sportstores.json` of CityMETER · Administrative Area (its DATA_METHOD, section 28). They are drawn from the points of this page and are no administrative area. Standing near is an observation, not a cause.
- **All the places of one brand or one company.** A view about one of them shows every place it has here and says first how they stand by province. It counts what this page holds under the filters that are on; it is not the whole network of the brand.
- **People round a point.** About how many people live within a distance of a point comes from CityMETER · Resident: the registered people of November 2026, shared over the buildings that should be homes, in squares of about 180 m. It is an estimate, rounded to two figures. It says nothing about who passes by, who buys, or tenants and workers registered elsewhere.
- **Kept places.** A place kept with «เก็บ» stays in the reader's own browser; which place it is, is never sent.

## Counting the use of the page (release 0.3.9)

When the page is left, one line of numbers goes to citymeter.pages.dev itself: which page, its language, a small or a wide screen, opened from another page of the site, by a link or by itself, first time, again or often, the seconds it was on screen, and how many times something was opened, found by typing, shared, kept, compared or followed (`js/shell/tally.js` holds the whole list). There is no name of a place in it, no words typed, no address, no code for a reader or a device, and no cookie; nothing ties one line to another. The lines are kept for up to three months, and totals after that. A line under the answer says so and turns it off for that browser; a browser that asks not to be tracked is not counted, and neither is a copy of the page on another site.

## What stands round them, and what customers say (release 0.3.10)

- **What stands round them** (`why` in `data/market/zones/sportstores.json` of CityMETER · Administrative Area; its DATA_METHOD, section 28): up to 900 places of this kind, each set against two businesses of another kind in the same district, like it inside or outside a shopping centre. Only what differs clearly is said, with the middle value of either side: people living near, students, markets, a main road and so on. It says what is there, not why they came.
- **What customers told those who asked** (`asked`): surveys, studies and interviews, each with its page, year, country and who was asked. An answer from another country says so. It is what those people said there and then, not the customers of every shop.
- **Registered people to December 2030** on the card of a neighbourhood are the middle of the projection. Until the release before this one the card gave the low end of its range, about 3 percentage points lower.

## How the published page receives the register (release 0.3.11)

- **The whole country first.** Every record with what a view of the country needs: its name, its area, its figures, and its point rounded to two decimals of a degree (about 1 km). Counts, lists, searches and shared links read this file alone.
- **The rest by province.** The exact point and what only the record's own panel says (its sources and links) come when a reader opens a record, a province or a district, or moves the map close enough for a kilometre to be seen (zoom 9). A record opens on its exact point; subdistricts are counted on exact points.
- **Nothing is dropped.** The file in this repository is whole. Where the site is put together it is divided and proved to make the same register again; a part of another release is never mixed in.
