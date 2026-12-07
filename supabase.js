const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_KEY;

let supabase = null;

if (supabaseUrl && supabaseKey) {
  supabase = createClient(supabaseUrl, supabaseKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

function getSupabaseClient() {
  if (!supabase) {
    throw new Error('SUPABASE_URL and SUPABASE_KEY environment variables are required.');
  }
  return supabase;
}

module.exports = { supabase, getSupabaseClient };
