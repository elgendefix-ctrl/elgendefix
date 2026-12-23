(() => {
  const config = window.APP_CONFIG;
  const supabaseLib = window.supabase;
  const nav = document.querySelector(".topbar nav");
  if (!config || !supabaseLib?.createClient || !nav) return;

  const link = document.createElement("a");
  link.href = "admin.html";
  link.textContent = "لوحة الإدارة";
  link.className = "admin-nav-link";
  link.hidden = true;
  nav.appendChild(link);

  const db = supabaseLib.createClient(config.supabaseUrl, config.supabaseAnonKey);
  let checkVersion = 0;

  async function refreshAdminLink() {
    const version = ++checkVersion;
    let isAdmin = false;

    try {
      const { data: userData, error: userError } = await db.auth.getUser();
      const user = userData?.user;
      if (!userError && user) {
        const { data, error } = await db
          .from("admin_users")
          .select("user_id")
          .eq("user_id", user.id)
          .maybeSingle();
        isAdmin = !error && !!data;
      }
    } catch (_) {
      isAdmin = false;
    }

    if (version === checkVersion) link.hidden = !isAdmin;
  }

  refreshAdminLink();
  db.auth.onAuthStateChange(() => {
    Promise.resolve().then(refreshAdminLink);
  });
})();