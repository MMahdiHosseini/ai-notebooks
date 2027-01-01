# AI Notebooks

نوت‌بوک‌ها داخل این مخزن نیستند. فهرست آن‌ها در `notebooks.json` است و هر نوت‌بوک مستقیم از یک مخزن **عمومی** GitHub خوانده می‌شود.

## اضافه کردن
فایل نوت‌بوک را در GitHub باز کنید، آدرس صفحه را کپی کنید و یک بخش به `notebooks.json` اضافه کنید (بین بخش‌ها ویرگول بگذارید و بعد از آخرین بخش ویرگول نگذارید):

```json
{
  "domain": "Computer Vision",
  "title": "YOLO basics",
  "description": "توضیح کوتاه",
  "url": "https://github.com/USER/REPO/blob/main/path/yolo.ipynb"
}
```

- `domain`، `title` و `url` لازم‌اند و `description` اختیاری است.
- هر `domain` جدید خودکار یک دسته می‌شود. ترتیب نمایش همان ترتیب فایل است.

## حذف
بخش آن نوت‌بوک را (همراه ویرگول اضافه) پاک کنید.

## انتشار و اجرا
با push کردن، GitHub Actions سایت را می‌سازد. برای اجرای محلی:

    node scripts/build.mjs
    python -m http.server -d _site 8000

## فیلدهای تازه
فایل سه بخش دارد: `icons`، `notebooks` و `projects`.

- `readme`: لینک GitHub فایل توضیحات `.md`
- `summary`: خلاصه‌ی ابتدای صفحه، یک متن یا فهرستی از پاراگراف‌ها
- `pinned`: مقدار `true` نوت‌بوک را بالای فهرست می‌برد
- `sources`: فهرست منابع به شکل `{ "title": "...", "url": "https://..." }`
- `icons`: نام آیکون هر حوزه از lucide.dev
- `projects`: کارهای در حال انجام با `title`، `domain`، `description` و به‌دلخواه `url` و `due` (مثل `2027-03` یا `دو ماه دیگر`)
