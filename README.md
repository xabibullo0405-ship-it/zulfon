# Zulfon — qurilish boshqaruvi


Mijoz kabineti: sotuvchi mavjud sotuvga login-parol yaratadi; direktor barcha mijozlar ro‘yxatini, sotuvchi o‘z mijozlarini ko‘radi. Mijozda xonadon/to‘lov ma’lumotlari, obyekt qurilish foizi va dushanba kungi prorab hisobotidan faqat suratlar bor. Mijozlar xodim limitiga kirmaydi. O‘rnatish uchun `supabase/migrations/202611010001_customer_cabinets.sql` va yangilangan `manage-members` Edge Function kerak — [yo‘riqnoma](SUPABASE_SETUP.md#mijoz-kabineti-1-noyabr).

PDF maketlari asosida yaratilgan o‘zbek tilidagi React/Vite kabineti. Supabase Auth, direktor/xodim rollari, xodimning o‘z profilini to‘ldirishi, hisobot yuborish va direktor tomonidan tasdiqlash qo‘shilgan.

## Ishga tushirish

Node.js 22.12+ yoki 24:

```sh
npm ci --cache /tmp/themelio-npm-cache
npm run dev -- --port 3000
```

Ishchi papka: `/workspace/themelio`. Production: `npm run build`, natija `dist/`. Vercel sozlamalari `vercel.json`da.

## Supabase’ni o‘rnatish

**[SUPABASE_SETUP.md](SUPABASE_SETUP.md)** qo‘llanmasini bajaring:

1. SQL Editor’da `supabase/migrations/202610150001_initial.sql` migratsiyasini, keyin `202610150002_report_photos.sql` va `202610160001_fix_auth_metadata_timing.sql` va `202610160002_management_workflows.sql`, so‘ng `202610210001_site_operations.sql` va `202610220001_accounting_and_workers.sql`, keyin `202610240001_owner_admin.sql` va `202610260001_material_usage.sql`, so‘ng `202610260002_account_removal.sql` `202611010001_customer_cabinets.sql` va `202611100001_dashboard_documents_finance.sql` `202611200001_staff_pay_tools_cashbook.sql` va `202612020001_material_control.sql` va `202612120001_report_approval.sql` va `202612120002_technical_supervisor.sql` va `202612140001_director_floor_pay.sql` va `202612160001_brigadier_blocks.sql` va `202612160002_concrete_control.sql` migratsiyalarini ketma-ket bajaring. Barchasi `supabase/migrations/` papkasida.
2. `supabase/functions/manage-members/index.ts` Edge Function’ni joylashtiring.
3. Server kaliti bilan `npm run provision` bajarib 1 direktor + 9 xodim hisobini yarating. Parollar faqat Git’dan chiqarilgan `.private/` fayliga yoziladi.
4. Saytda login, profil, hisobot yuborish va tasdiqlashni ikki qurilmada tekshiring.

Public loyiha URL/kaliti kodda sozlangan, `.env.example` orqali almashtirilishi mumkin. Public kalit jadvallar yoki Auth hisoblarini yaratishga ruxsat bermaydi. Server kalitlari hech qachon `VITE_*` ichiga kiritilmaydi.

Eski mahalliy brauzer hisoblari serverga avtomatik ko‘chirilmaydi. Supabase o‘rnatilmaguncha haqiqiy tizim tayyor deb hisoblamang.

## Imkoniyatlar

- **Brigadir qavat haqi (direktorda):** direktor va texnik nazoratchi har brigadirga hisoblangan, berilgan va berilishi kerak summani, qavatlar ro‘yxati va to‘lovlar tarixi bilan ko‘radi (faqat o‘qish).

- **Texnik nazoratchi:** direktordan keyingi xodim. Lavozimi "Texnik nazoratchi" bo‘lgan hisob direktor kabinetining deyarli hamma imkoniyatiga ega, faqat hisob yarata olmaydi, parolni tiklay olmaydi, xodimni ishdan bo‘shata yoki o‘chira olmaydi.

- **Hisobot tasdiqlash:** brigadir hisobotini obyekt prorabi tasdiqlaydi yoki sabab yozib qaytaradi; prorab va boshqa xodimlar hisoboti darhol qabul qilinadi, uni hech kim tasdiqlamaydi. Direktor hisobotlarni faqat ko‘radi.

- **Material nazorati:** direktor yoki obyekt muhandisi har obyekt uchun ish turi bo‘yicha material normasini kiritadi (qo‘lda yoki Excel shablon orqali, saqlashdan oldin ko‘rib chiqiladi, o‘zgarishlar tarixi saqlanadi). Reja va fakt, normadan oshish ogohlantirishi, ish turi / brigada / blok-qavat / material bo‘yicha tahlil (direktor va hisobchida qiymati bilan) va Excel.
- **Aniq sarf:** brigadir sarfni ish turi, blok va qavat bilan yozadi; eski erkin matnli yozuvlarni keyin ish turiga biriktirish mumkin.
- **Material so‘rovi:** brigadir so‘raydi, prorab norma holatini ko‘rib tasdiqlaydi (miqdorni kamaytirishi yoki sabab bilan rad etishi mumkin), omborchi shu so‘rov bo‘yicha to‘liq yoki qismlab beradi.

- O‘zbekcha/ruscha interfeys: pastki o‘ng burchakdagi O‘z / Рус tugmalari. Til shu brauzerda saqlanadi, formadagi ma’lumotlar va sessiya saqlanib qoladi. Ismlar va foydalanuvchi yozgan hisobotlar tarjima qilinmaydi. PDF yorliqlari tanlangan tilda chiqadi.


- Supabase login/parol va sessiya; rol bazadan aniqlanadi.
- Loyiha egasi uchun alohida Admin: barcha hisoblar (direktor ham), kabinetlarni egasi parolisiz boshqarish, global ko‘rish va admin amallari tarixi. Admin hisobini faqat Supabase egasi `scripts/create-admin.sql` bilan yaratadi; u 10 ta ishchi hisob limitiga kirmaydi.
- Jami 10 hisob chegarasi, direktor boshqaradigan lavozim va login-parol yaratish.
- Xodim profilini o‘zi to‘ldiradi; yakunlangach direktor ro‘yxatida ko‘rinadi.
- Ertalabki/yakuniy hisobotlar, faqat kamerada olingan rasmlar (5 tagacha), sana filtri, direktor tasdig‘i yoki sabab bilan bekor qilish, rasmlar bilan PDF eksport. Rasmlar yopiq Supabase Storage bucketida saqlanadi.
- Direktor obyekt yaratadi, xodimga obyekt biriktiradi; topshiriq yaratadi, tahrirlaydi va o‘chiradi. Xodim bajarilish foizini yangilaydi.
- Xodimni ishdan bo‘shatish, qaytarish va profilini o‘chirish; tarixiy hisobotlar saqlanadi.
- Sotuvchi kabinetida sotuv yaratish/tahrirlash, xaridor, kvartira, tushgan to‘lov va qarzdorlik. Direktor sotuvlarni faqat kuzatadi.
- Direktorning xodimga xabar yuborishi, xabarlar uchun bazada shaxsiy ruxsatlar.
- Obyektning manzili, blok/qavat soni, tugash sanasi va yopiq PDF hujjatlari.
- Barcha xodimlar uchun Hisobotlar, Topshiriqlar va shaxsiy Chat.
- Omborchi: yuqoridagi Kirim tugmasidan saqlangan material turini tanlash, taqsimot/qaytarish; direktor: qoldiq; prorab: qoldiq va taqsimot; brigadir: faqat olingan materiallar. Brigadirlar qo‘lidagi qoldiq qaytarishlar ayrilgan holda alohida ko‘rinadi.
- Brigadir o‘ziga berilgan materialni “Ishlatildi” orqali sarfga chiqaradi: qoldiq kamayadi, izoh va tarix saqlanadi; ombor qoldig‘i qayta o‘zgarmaydi.
- Prorab quruvchilarni brigadir bo‘yicha saralaydi; holat yorliqlaridagi sonlar ham shu brigadirga moslanadi.
- Brigadir quruvchi, pasport raqami, 14 raqamli JSHSHIR va majburiy pasport rasmlarini yuboradi. Prorab tasdiqlaydi yoki ishdan bo‘shatadi; quruvchilar uchun login yaratilmaydi.
- Hisobchi xodimlar oyligi va to‘lovlarini oy bo‘yicha yuritadi, ombor kirimlari xarajatini qayd qiladi, brigadirlardagi faol quruvchilar sonini ko‘radi. Direktor va quruvchilar oylikka kiritilmaydi.
- Admin foydalanuvchini (direktorni ham) tasdiq bilan o‘chiradi; tarix saqlanadi. Eski parol o‘qilmaydi, unutgan foydalanuvchiga yangi parol beriladi.
- Admin, direktor va xodimlar chati: suhbatlar ro‘yxati, qidiruv, xabar pufakchalari, suhbat qoralamalari va mobil ko‘rinish.
- Mobil ko‘rinish, qidiruv, arxiv, profil, bildirishnomalar.

Galereyadan rasm tanlash yo‘q. PDF uchun Unicode shriftlar ilovaga kiritilgan; litsenziya `src/assets/DejaVu-LICENSE.txt` ichida.

## Testlar

```sh
npm run test:db
npm run test:edge
npm run test:pdf
# Dev server 3000-portda ishlab turgan bo‘lishi kerak:
BROWSER_PATH=/usr/bin/chromium npm run test:ui
npm run build
```

Chromium bo‘lmasa `npx playwright install chromium`, so‘ng `npm test`. `BASE_URL` test serverini o‘zgartiradi. Baza testlari haqiqiy SQLni lokal PostgreSQL/PGlite’da bajaradi; Edge/UI testlari Supabase API’larini mock qiladi. Bu testlar haqiqiy Supabase deploymenti yoki real hisoblar yaratilganini tasdiqlamaydi.
