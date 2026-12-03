# Syðra-Pally

Tippleikur vinahópsins fyrir HM í pílu 2026/27. Hýst á GitHub Pages, gögn og aðgangar í Supabase.

## Uppsetning

1. **Supabase:** Keyrðu `sydra-pally.sql` einu sinni í SQL Editor. Slökktu svo á
   *Authentication → Sign In / Providers → Email → Confirm email*.
2. **Stillingar:** Opnaðu `config.js` og settu inn *Project URL* og *anon public* lykilinn
   (Project Settings → API).
3. **GitHub:** Búðu til nýtt public repo (t.d. `sydra-pally`) og hlaðaðu upp
   `index.html`, `app.js` og `config.js` (Add file → Upload files → Commit).
4. **Pages:** Settings → Pages → Source: *Deploy from a branch* → Branch: `main` / `(root)` → Save.
   Eftir 1–2 mínútur er síðan á `https://NOTANDANAFN.github.io/sydra-pally/`.
5. **Supabase slóð:** Authentication → URL Configuration → *Site URL*: settu inn slóðina úr skrefi 4.
6. **Umsjónarmaður:** Búðu þér til aðgang á síðunni og keyrðu svo í SQL Editor:
   `insert into public.admins (user_id) select id from auth.users where email = 'thitt@netfang.is';`
   Endurhlaðaðu síðuna – þá birtist flipinn *Stjórn*.

## Gleymt lykilorð
Supabase → Authentication → Users → veldu notanda → *Send password recovery* eða eyddu og láttu hann skrá sig aftur.
