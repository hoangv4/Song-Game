// Your Supabase project's keys (Supabase: Project Settings -> API Keys).
// The publishable/anon key is meant to be public: the database only lets players call the game's functions (see static/setup.sql).
// Leave both empty and votes/rankings are only saved in each player's own browser.
window.GAME_CONFIG = {
  supabaseUrl: "",      // e.g. "https://abcdefghijklmnop.supabase.co"
  supabaseAnonKey: "",  // the "Publishable key" (sb_publishable_...) or the older "anon public" key
};
