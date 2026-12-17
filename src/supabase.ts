import { createClient } from '@supabase/supabase-js'

const supabaseUrl = 'https://wkulwvtwvykdexwirtjr.supabase.co'
const supabaseAnonKey = 'sb_publishable_oaxQdasbWiwWEf88Uq1szQ_FXvJwTl1'

export const supabase = createClient(supabaseUrl, supabaseAnonKey)
