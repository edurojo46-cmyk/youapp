-- Agregar columna opcional user_label en public.page_visits para identificar visitantes con sesión iniciada en YOUAPP
ALTER TABLE public.page_visits
  ADD COLUMN IF NOT EXISTS user_label text;
