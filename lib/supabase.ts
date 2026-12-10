import { createClient } from "@supabase/supabase-js";

// Browser-safe: the publishable key only. Row level security does the rest.
export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
);
