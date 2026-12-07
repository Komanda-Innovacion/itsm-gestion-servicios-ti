-- Add foreign key relationship between newsletters and profiles for author_id
ALTER TABLE public.newsletters
ADD CONSTRAINT newsletters_author_id_fkey 
FOREIGN KEY (author_id) REFERENCES public.profiles(id) ON DELETE SET NULL;