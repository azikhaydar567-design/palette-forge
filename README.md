# PaletteForge — rang palitra generatori

Faqat HTML, CSS va vanilla JavaScript bilan yozilgan rang palitra generatori.

## Ishga tushirish

1. Papkani VS Code'da oching.
2. `index.html` faylini oching va **Live Server** kengaytmasi bilan ishga tushiring
   (fayl ustida o'ng tugma → "Open with Live Server").
   Live Server bo'lmasa, `index.html` faylini to'g'ridan-to'g'ri brauzerda oching —
   sayt internetsiz ham ishlaydi (shriftlar uchun internet kerak bo'ladi).

## Fayl tuzilishi

```
palette-forge/
├── index.html      → sahifa tuzilishi
├── css/style.css   → dizayn
├── js/script.js    → barcha mantiq (generatsiya, qulf, nusxalash, sevimlilar)
└── README.md
```

## Imkoniyatlar

- Tasodifiy 5 rangli palitra generatsiyasi
- 6 ta uyg'unlik rejimi: tasodifiy, analogik, komplementar, triadik,
  split-komplementar, monoxrom
- Har bir HEX kodni bosib clipboard'ga nusxalash
- Rangni qulflab, yangi palitra yaratganda uni saqlab qolish
- Sevimli palitralarni saqlash, yuklash va o'chirish (brauzer xotirasida —
  `localStorage`, qurilmada saqlanadi)
- **Space** tugmasi orqali yangi palitra yaratish
- To'liq responsive — kompyuter va telefon uchun moslashgan
