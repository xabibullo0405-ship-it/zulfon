# Zulfon — loyiha qo‘llanmasi (Claude uchun)

Zulfon — qurilish kompaniyasi uchun o‘zbek tilidagi boshqaruv kabineti: obyektlar, xodimlar, hisobotlar, ombor, hisobchilik, sotuv va mijoz kabineti. Interfeys o‘zbekcha, ruscha tarjima qo‘shimcha. Foydalanuvchi bilan o‘zbek tilida gaplashing.

## Joriy deploy (ommaviy ma'lumot, maxfiy emas)
- Sayt: https://themelio.vercel.app/ — Vercel loyihasi: https://vercel.com/themelio/zulfon
- Supabase loyiha ID: `pumkmcpekrbshcvfojim` (URL va publishable kalit `src/lib/supabase.js` va `.env.example` da).
- Biznes modeli: Zulfon oylik obuna sifatida sotiladi; hozir bitta xaridor kompaniya uchun tayyorlanmoqda (har mijozga alohida Supabase/Vercel nusxa, single-tenant). Bu muhitdan Vercel/Supabase'ga kirib bo‘lmaydi — deploy va SQL’ni egasi bajaradi.

## Texnologiyalar
- **Frontend:** React 19 + Vite 6, faqat JavaScript/JSX (TypeScript yo‘q). Ikonlar: `lucide-react`.
- **Backend:** Supabase (Postgres + Auth + Storage + Realtime + Edge Function). Alohida server yo‘q.
- **PDF:** `pdf-lib` + DejaVu shriftlari. **Excel:** `exceljs`. Ikkalasi tugma bosilganda `import()` bilan yuklanadi.
- **Deploy:** Vercel (`vercel.json`: `npm ci`, `npm run build`, `dist/`, xavfsizlik sarlavhalari).
- Node 22.12+ yoki 24 kerak.

## Buyruqlar
```sh
npm run dev -- --port 3000   # lokal ishga tushirish
npm run build                # production build (dist/)
npm test                     # barcha testlar (quyiga qarang)
npm run provision            # 1 direktor + 9 xodim hisobini yaratadi (SUPABASE_SERVICE_ROLE_KEY kerak)
```
Alohida testlar: `npm run test:db | test:edge | test:pdf | test:ui | test:customers:views`.
`tests/cloud-smoke.cjs` Playwright brauzerini talab qiladi (`npx playwright install`).

## Tuzilma
```
src/main.jsx            Direktor kabineti (App) va kirish nuqtasi
src/CloudProvider.jsx   Auth, ma'lumot yuklash, rol bo'yicha yo'naltirish, useCloud()
src/EmployeeAccess.jsx  Xodim kabineti (rolga qarab bo'limlar)
src/AdminConsole.jsx    Loyiha egasi (admin) paneli; AdminScope.jsx — xodim nomidan ko'rish
src/SiteOperations.jsx  Obyektlar, ombor (Warehouse), MaterialReports, quruvchilar, chat
src/Management.jsx      Topshiriq, hisobot ko'rib chiqish, sotuvlar
src/Accounting.jsx      Hisobchi: oyliklar, ombor xarajatlari, brigadalar
src/Customers.jsx, CustomerCabinet.jsx   Mijoz kabineti (sotuvchi yaratadi / mijoz ko'radi)
src/Dashboard.jsx       Direktor ko'rsatkichlar paneli; Alerts.jsx — bildirishnomalar ro'yxati/qo'ng'iroqcha
src/Drawings.jsx        Chizmalar kutubxonasi (blok/qavat/bo'lim, PDF ko'rish); direktor boshqaradi, hamma ko'radi
src/Finance.jsx         Oylik moliyaviy hisobot (direktor va hisobchi), Excel
src/Salaries.jsx, Floors.jsx, Tools.jsx, Cashbook.jsx   Oylik/avans, qavat haqi, asboblar, kirim-chiqim kitobi
src/Requests.jsx        Material so'rovlari; UsageFields.jsx — sarfda ish turi/blok/qavat
src/CrewReports.jsx      Prorab: brigadir hisobotlarini tasdiqlash/qaytarish
src/Offline.jsx         Internet yo'q banneri; lib/offlineQueue.js — oflayn hisobot navbati (IndexedDB)
src/ReportPhotos.jsx    Faqat kameradan olingan hisobot rasmlari
src/lib/                supabase.js, staffRoles.js, pagedRows.js, materialBalances.js,
                        materialReport.js (hisob-kitob), materialXlsx.js (Excel), financeReport.js + financeXlsx.js (moliya), alerts.js, pdf*.js, siteFiles.js
src/i18n/               index.js (ui()), ru.js (lug'at), LanguageRoot.jsx (til + xatolik ushlagich)
supabase/migrations/    Ketma-ket SQL migratsiyalar (sana bilan nomlangan)
supabase/functions/manage-members/index.ts   Hisob yaratish/parol tiklash (service_role bilan)
scripts/                provision-users.mjs va SQL: create/reset admin, director, diagnostika
tests/                  Node skriptlari; DB testlari PGlite ichida migratsiyalarni ishga tushiradi
```

## Arxitektura
- **Ma'lumot oqimi:** `CloudProvider` kirishdan keyin barcha jadvallarni `pagedRows` bilan o'qib bitta `snapshot` qiladi (30 soniyada, fokusda va realtime o'zgarishda yangilanadi). Komponentlar `useCloud()` orqali oladi.
- **Yozish:** frontend jadvalga to'g'ridan-to'g'ri yozmaydi. Hamma yozuv `rpc(nom, args)` orqali Postgres funksiyalariga (`security definer`) ketadi; muvaffaqiyatdan keyin `refresh()` chaqiriladi.
- **Rollar:** bazada `app_role` = `admin | director | employee | customer`. Xodim kichik roli `src/lib/staffRoles.js` dagi `staffRole()` bilan **lavozim matnidan** aniqlanadi: `foreman` (prorab), `brigadier`, `warehouse` (omborchi), `accountant` (hisobchi), `employee`. Sotuvchi esa `members.access_area='sales'`. Yangi lavozim qo‘shsangiz `staffRoles.js` va SQL `themelio_private.staff_role()` ikkalasini yangilang.
- **Kabinet tanlash:** `CloudProvider` admin → `AdminConsole`, director → `App`, boshqalar → `EmployeeCabinet`; `themelio_role==='customer'` bo‘lsa `CustomerCabinet`.
- **Xavfsizlik:** RLS hamma jadvalda yoqilgan; yordamchi funksiyalar `themelio_private` sxemasida (`staff_role()`, `my_project()`, `work_uid()`, `is_admin()`). Admin xodim nomidan amal qilsa `admin_act(...)` orqali, ruxsat etilgan funksiyalar ro‘yxati (whitelist) bilan va `admin_audit` ga yoziladi. Yangi RPC admin ham chaqirishi kerak bo‘lsa, `admin_act` ichidagi `case` ga qo‘shing.
- **Hisob yaratish:** faqat Edge Function `manage-members` (create, reset-password, create-customer). Jami 10 ta ishchi hisob (1 direktor + 9 xodim) chegarasi; admin va mijozlar hisobga kirmaydi. Login `@accounts.themelio.invalid` soxta email bilan saqlanadi (`loginEmail()`).
- **Ombor:** `inventory_items` + `inventory_movements` (`kind`: `receipt`, `issue`, `return`, `usage`). Brigadir qoldig‘i = issue − return − usage (`materialBalances.js`). Miqdorlar 0.001 aniqlikda — hisoblashda mingdan birlarda (butun son) ishlang, float emas. Sarf (`consume_material`) bir nechta yetkazib berishga bo‘linishi mumkin, `operation_id` bilan birlashtiriladi.
- **Idempotentlik:** mutatsiyalar klientda yaratilgan UUID (`crypto.randomUUID()`) bilan yuboriladi, qayta urinish xavfsiz. Shu uslubni saqlang.
- **Storage:** yopiq bucketlar: `report-photos`, `worker-passports`, `project-documents` (+ mijoz rasmlari). Yuklash `uploadSiteFile` orqali, fayl turi bayt sarlavhasidan tekshiriladi (JPEG/PNG ≤5 MB, PDF ≤10 MB).
- **Vaqt zonasi:** hamma joyda `Asia/Tashkent` (UTC+5, yozgi vaqt yo‘q). Oy/kun chegaralari shunga qarab hisoblanadi.
- **Migratsiya mosligi:** bo‘limlar `schemaReady/operationsReady/accountingReady` bayroqlari bilan yangi jadvallar yo‘q bo‘lsa ham yiqilmaydi, "migratsiyani bajaring" xabari chiqadi.

- **Moliya:** `finance_data()` RPC (faqat hisobchi/direktor) xom qatorlarni qaytaradi, oy bo'yicha hisob-kitob brauzerda (`financeReport.js`, pul tiyinda, miqdor mingdan birda). Jadval RLS (payroll/receipt_costs faqat hisobchi) o'zgarmagan. Sotuvda to'lov tarixi yo'q — faqat jami `paid`, shu sabab "tushum" shu oy sotuvlari bo'yicha.
- **Bildirishnomalar** mavjud ma'lumotdan hisoblanadi (`alerts.js`), bazada saqlanmaydi. Telegram/push hali yo'q.
- **PWA:** `public/sw.js` faqat bir origin GET fayllarini keshlaydi (Supabase hech qachon). Versiyani o'zgartirish uchun `CACHE` nomini yangilang. Oflayn navbat faqat hisobot yuborish uchun.
- **admin_act** yangi migratsiyada `pg_get_functiondef` + `replace` bilan yangilanadi (to'liq nusxa ko'chirilmaydi). Yangi RPC qo'shsangiz shu usuldan foydalaning va `tests/finance.mjs` dagi kabi tekshiring.

- **Oylik:** `salary_history` (oshirishlar tarixi) + `payroll` (oy qatori: oylik, to'langan) + `payroll_entries` (premya/avans/to'lovlar). Premya = avans: oylikdan ayriladi (qo'shilmaydi). Hisob `lib/salary.js`. Brigadirlar oylik olmaydi.
- **Qavat haqi:** `floor_rates` + `floor_works` (summa tugatilgan paytdagi narxda saqlanadi) + `floor_payments`. Prorab `complete_floor`, hisobchi narx va to'lov. Direktor/nazoratchi faqat o'qiydi (`Floors` dagi `overseer`, `*_director_read` siyosatlari). Moliya hisobotiga hisoblangan xarajat sifatida kiradi.
- **Asboblar:** `tools` + `tool_movements` (add/loan/return/lost/write_off, butun son). Qoldiq `lib/toolStock.js`; `move_tool` jadvalni `for update` bilan qulflaydi.
- **Kirim/chiqim:** `cash_entries` + yopiq `finance-files` bucket (`finance_file_allowed`). Moliya hisobotida alohida ko'rsatiladi, hisobga aralashtirilmaydi.
- **CloudProvider** yangi jadvallarni rolga qarab yuklaydi (`EXTRA_BY_ROLE`); yangi jadval qo'shsangiz `AdminScope.jsx` da ham filtr yozing.

- **Material sarfi va so'rovlari:** `work_types` (9 ta tayyor; yangisini qo'shadigan ekran yo'q); sarfda `work_type_id/block_label/floor_label` (`consume_material_detailed` ichida `consume_material`). So'rovlar: `material_requests` + `material_request_lines` (brigadir `create_request` → prorab/direktor `decide_request` → omborchi `issue_request_line`, u `move_inventory` ni chaqiradi). Brigadir ombor qoldig'ini ko'rmaydi (`material_catalogue`). `consumption_data()` RPC ni "Brigada materiallari" va "Kunlik hisobot" ishlatadi. **"Material nazorati" bo'limi (normalar, reja/fakt) 2026-12-16 da egasi qarori bilan olib tashlangan** — `material_norms`, `norm_changes`, `import_norms`, `norm_status` bazada qoladi, ekrani yo'q; qayta so'ralmasa tiklamang. Muhandis = lavozim "Muhandis" (`isEngineer`).
- **Brauzer sinovi:** `tests/material-e2e.mjs` Supabase so'rovlarini haqiqiy migratsiyalar ishlayotgan PGlite'ga ulaydi; yangi oqimlar uchun shu usulni afzal ko'ring. Ishga tushirish: dev server + `BASE_URL`, `BROWSER_PATH` (o'rnatilgan Chrome bo'lsa `npx playwright install` shart emas), `SCREENSHOTS=papka`.

- **Hisobot tasdiqlash:** brigadir hisoboti `review` holatida prorabni kutadi, boshqalarniki darhol `accepted` (trigger `themelio_report_status`, `report_start_status()`; obyektda prorab bo'lmasa ham `accepted`). `decide_report` faqat shu obyekt prorabi va faqat brigadir hisoboti uchun (`can_review_report`); direktor tasdiqlay olmaydi, faqat o'qiydi. RLS va `report-photos` Storage siyosatiga prorab o'qishi qo'shilgan. Direktor-darajasidagi yangi rol (texnik nazoratchi) qo'shilsa, hisobot va rasm o'qish siyosatlariga ham qo'shing.

- **Brigadir bloklari:** `brigadier_blocks` (brigadir + obyekt + `'A blok'` yorlig‘i), `set_brigadier_blocks` (direktor, nazoratchi, admin yoki shu obyekt prorabi; ro‘yxatni to‘liq almashtiradi). Bloksiz brigadir qulflanadi: `themelio_private.block_guard()` triggeri hisobot, sarf, so‘rov, quruvchi va topshiriq yozuvini rad etadi; sarf/so‘rovda faqat o‘z bloki. Frontendda `blocksReady` (migratsiyagacha hech kim qulflanmaydi), `lib/blocks.js`, `BrigadeBlocks.jsx`. Brigadir yozadigan yangi jadval qo‘shsangiz triggerga qo‘shing. Testlarda brigadir amal qilishidan oldin blok biriktiring.

- **Brigada materiallari:** `BrigadeMaterials.jsx` (direktor, nazoratchi, hisobchi, prorab; faqat o‘qiydi) `consumption_data()` harakatlaridan `brigadeMaterials()` bilan olgan/qaytargan/ishlatgan/qoldiqni hisoblaydi. Yangi SQL yo‘q, `consumption_data` RPC ga bog‘liq.

- **Kunlik hisobot:** `DailyReport.jsx` (direktor, nazoratchi; prorab o‘z obyekti va o‘ziga ko‘rinadigan hisobotlar). Hisob `lib/dailyReport.js` (material `consumption_data()` dan, ish hisobotlari snapshot’dan; kun chegarasi Toshkent vaqti), Excel `dailyXlsx.js`, PDF `dailyPdf.js`, umumiy sarlavhalar `dailyText.js`. Yangi SQL yo‘q.

- **Beton nazorati:** `concrete_pours` (prorab: `add_concrete`, `cancel_concrete`; yozuv o‘chirilmaydi, `cancelled_at`) + `concrete_costs` (hisobchi: `set_concrete_price`; narx bor yozuvni bekor qilib bo‘lmaydi; prorab narxni ko‘rmaydi). `Concrete.jsx`, `lib/concrete.js`, `concreteFiles.js`; PDF jadvallari `lib/pdfSheet.js` (kunlik hisobot bilan umumiy). Beton narxi moliya hisobotiga kirmaydi. Bayroq `concreteReady`.

- **Texnik nazoratchi:** lavozim matni "Texnik nazoratchi" (`isSupervisor`, SQL `is_supervisor()`), `app_role` baribir `employee`. SQL `is_director()` endi direktor, admin va nazoratchini qamraydi (RLS, Storage, RPC). Faqat hisob boshqaruvi `is_account_manager()` bilan cheklangan (`set_employee_state`; Edge Function allaqachon employee'ni rad etadi). Frontendda nazoratchi `App` (direktor kabineti) ochadi; hisob yaratish/parol/bo'shatish tugmalari `isSupervisor` bilan yashiriladi. `staff_role()` 'supervisor' qaytaradi. Direktor huquqini taqsimlaydigan yangi funksiya yozsangiz `is_director()` yoki `is_account_manager()` dan birini ongli tanlang.

## Kod uslubi
- Fayllar zich yoziladi: uzun satrlar, 1 bo‘shliq indent, `;` bilan qisqa ifodalar. Yangi kodni ham shu uslubda yozing, katta refaktor qilmang. Fayllarni to‘liq qayta yozmang — `Edit` bilan nuqtali o‘zgartiring.
- Foydalanuvchiga ko‘rinadigan har bir matn `ui('...')` ichida, **o‘zbekcha matn kalit** bo‘ladi; ruscha tarjimani `src/i18n/ru.js` ga qo‘shing. Foydalanuvchi kiritgan matn tarjima qilinmaydi.
- Stil: `src/styles.css` (bitta fayl, mavjud sinflar: `panel`, `btn primary`, `section-heading`, `site-table`, `filter-row`, `button-row`). Dizaynni mos tuting, planshet/telefonda ishlashi kerak.
- Og‘ir kutubxonalar (PDF, Excel) faqat `import()` bilan, boshlang‘ich bundle’ga qo‘shilmasin.

## Yangi funksiya qo‘shish tartibi
1. Kerak bo‘lsa `supabase/migrations/YYYYMMDDNNNN_nom.sql` yarating (RLS, `security definer set search_path=''`, `revoke ... from public,anon`, `grant execute ... to authenticated`).
2. Admin ham ishlatsa `admin_act` whitelist’ini yangilang.
3. Komponent `useCloud()` + `rpc()` dan foydalansin.
4. `tests/` ga sinov qo‘shing va `package.json` dagi tegishli `test:*` skriptiga ulang.
5. `README.md` (migratsiyalar ro‘yxati) va `SUPABASE_SETUP.md` ni yangilang.

## Testlar
- `tests/*.mjs` (DB): `@electric-sql/pglite` ichida `auth`/`storage` soxta sxemalari va barcha migratsiyalar ketma-ket bajariladi; RLS, rol ajratish, idempotentlik, admin whitelisti tekshiriladi. Yangi migratsiya yaratsangiz, mos testni qo‘shing.
- `edge.mjs`, `customer-edge.mjs`: Edge Function handler’i soxta Auth Admin API bilan.
- `pdf.mjs`, `material-report.mjs`, `material-balances.mjs`, `finance-report.mjs`: sof mantiq va fayl generatsiyasi. `finance.mjs` va `staff-pay.mjs` — yangi migratsiyalar (PGlite); `staff-pay-lib.mjs` — asbob/oylik/narxli hisobot mantig'i. `new-views.mjs` — yangi ekranlarni server tomonda render qilib tekshiradi.
- `cloud-smoke.cjs`: Playwright, haqiqiy brauzer (soxta HTTP). `material-control.mjs` (SQL), `material-control-lib.mjs`, `material-views.mjs` — material sarfi va so'rovlari; `material-e2e.mjs` — brauzer + haqiqiy SQL.

## Maxfiylik va ehtiyot choralari
- `SUPABASE_SERVICE_ROLE_KEY` / `sb_secret_*` hech qachon `VITE_*` ga yoki Git’ga tushmasin. `.env*` (`.env.example`dan tashqari) va `.private/` Git’da ignor qilingan.
- `supabase.js` dagi URL va `sb_publishable_` kalit ommaviy (RLS himoya qiladi) — maxfiy emas.
- Parollar faqat yaratilish paytida bir marta ko‘rsatiladi; saqlanmaydi. Admin parolini tiklash: `scripts/reset-admin.sql`.
- Supabase bazasiga bu muhitdan ulanib bo‘lmaydi: migratsiya va SQL skriptlarni egasi Supabase SQL Editor’da bajaradi. Bazaga tegadigan o‘zgarishlarni commit qilishdan oldin foydalanuvchiga eslatib qo‘ying.
- Kutubxonalar: `xlsx` (SheetJS) npm versiyasi eskirgan/zaif, shu sabab `exceljs` tanlangan.
