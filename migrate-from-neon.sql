-- این کوئری را در SQL Editor سایت Neon اجرا کنید.
-- خروجی آن دستورهای INSERT است؛ ستون نتیجه را کپی و در Console دیتابیس D1 اجرا کنید.
-- خروجی شامل اطلاعات مراجعان است: آن را در گیت‌هاب نگذارید.

CREATE OR REPLACE FUNCTION d1_quote(t text) RETURNS text LANGUAGE sql AS $$
  SELECT CASE WHEN t IS NULL THEN 'NULL'
    ELSE '''' || replace(replace(replace(t, '''', ''''''), E'\r', ''), E'\n', '''||char(10)||''') || '''' END
$$;

SELECT format('INSERT INTO appointments (id,name,phone,subject,session_type,notes,created_at,status) VALUES (%s,%s,%s,%s,%s,%s,%s,%s);',
  id, d1_quote(name), d1_quote(phone), d1_quote(subject), d1_quote(session_type), d1_quote(notes), d1_quote(created_at), d1_quote(status)) AS sql
FROM appointments
UNION ALL
SELECT format('INSERT INTO contact_methods (id,kind,label,value,position,is_visible) VALUES (%s,%s,%s,%s,%s,%s);',
  id, d1_quote(kind), d1_quote(label), d1_quote(value), position, is_visible)
FROM contact_methods
UNION ALL
SELECT format('INSERT INTO about_sections (id,title,content,position,is_visible,align) VALUES (%s,%s,%s,%s,%s,%s);',
  id, d1_quote(title), d1_quote(content), position, is_visible, d1_quote(align))
FROM about_sections;
