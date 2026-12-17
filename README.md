# PairPlay 💜 — Two hearts, one playground

A private web playground for couples — long-distance or on the same couch. Answer questions, play games, complete challenges, trade love notes and keep a shared photo timeline. Web only (React + Vite + Tailwind + Supabase), deployable to Vercel or Netlify.

- **Long-distance mode** — two accounts, two devices, one live room. Synchronized questions, hidden answers until reveal, turns, timers, reactions, presence, reconnection.
- **Together mode** — pass-the-phone on one device, no second account needed.
- **26 games** — the 10 classics (Who Knows Who Better?, Would You Rather?, Truth or Dare, Couple Trivia, Memory Lane, This or That, Deep Talk, Couple Challenges, Guess My Answer, Love Language Quiz) **plus 16 new ones**:
  - **Bisaya & Pinoy 🌴** — Visayan *behavior and culture*, written in plain English: *Would You Rather: Bisaya Edition*, *This or That: Pinoy Edition*, *Pinoy & Visayas Trivia*, *Fiesta Truth or Dare*, *Pamilya & Pangarap* (deep talk), *Our Story, Bisaya Style* and *How Well Do You Know Me? Bisaya Edition*. Think fiesta, videoke, lechon, big families, pasalubong, harana and Cebu/Bohol/Siargao trips. Short **tips** under some questions explain local terms (kamayan, pasalubong…); hide them in Settings.
  - **Intimacy 🌶️ (18+, explicit tier)** — five adults-only games that talk openly about desire and sex, always consent-first and never pornographic: *Desire Menu* (a private yes / maybe / no traffic-light menu of ideas, matches score, differences are a conversation), *Tonight's Mood* (this-or-that bedroom preferences), *After Dark Truth or Dare*, *Know My Desires* (guess what turns your partner on) and *After Dark Talk* (honest conversations about wants, needs, boundaries and closeness, including long-distance). They carry the `explicit` tag on top of `naughty`, so every protection below applies, with stronger wording: a consent checkbox ("we are both adults and we both want to play this") before the start button unlocks, a warning for whoever joins the room, "skip or stop any time" on every screen, and no featuring anywhere. Safe words, aftercare and "a no is a full answer" are built into the content.
  - **Init 🔥 (18+)** — *Would You Rather*, *Truth or Dare*, *Guess Me* and *This or That* in a flirty/playful style ("init" means hot in Bisaya), **never explicit**. Hidden until a couple opts in on that device, started only after an "we are both 18+ and comfortable" confirmation, announced to a partner who joins by link, excluded from "Quick game", and every question can be skipped.
- **Couple space** — daily question, love notes, memories (private photos with albums, a full-screen swipeable viewer, bulk select, multi-photo upload and "On this day"), calendar & reminders, streak (a missed day never punishes), badges, friendly scoreboard. **It only opens once your partner has accepted the invitation**: until then everything in it is locked, enforced by the database (RLS and the RPCs), not just by hidden buttons. You can still play Together mode meanwhile.
- **Monthsaries & anniversaries 💞** — set the date you got together and every **monthsary** appears in the calendar (with reminders from 3 days before). Every 12th month is the anniversary. Special **monthsary** and **anniversary challenges** unlock within 3 days either side of the date (checked by the server) and can be completed once per occasion by each partner.
- **Clear instructions in every game** — each room says in plain words what to do right now ("Pick one in secret", "Guess what Kit says", "Your call", "Waiting for Kit…"), adjusted for the game, your role, long-distance or one phone. A three-step strip shows where the round is, cards say how points are earned ("Same pick: +10 each"), a **How to play** button in the top bar opens the full rules, points, tips and controls at any moment (the waiting room shows them openly), Truth or Dare explains each choice, and the results screen explains the scoring and marks each answer in the recap. Guides live in `src/data/gameGuide.js` and a database test checks every active game has one. No database change needed.
- **Fresh daily questions and challenges, no early repeats** — the pool grew from 48 daily questions to about 420 (connection, memory, gratitude, growth, support, fun, future, romance, values, adventure and a large Filipino-flavored set, all suitable for any couple), and the challenges to about 105 daily, 58 weekly, 36 anytime, 24 monthsary and 16 anniversary. Everything now rotates through its whole pool in a fixed, scrambled order: **every question or challenge is shown once before any comes round again** (the old date-hash pick repeated within days and even served the same question two days running). Once either of you has answered or completed today's pick it stays put, so adding or retiring content never swaps it mid-day. The Challenges page lists what is on today (today's daily, this week's weekly, six monthsary or anniversary ones around the occasion) plus the anytime menu and your own challenges, and only those can be completed, so a bigger pool cannot be used to farm points. Needs migration 17; the page still works without it.
- **Daily question, upgraded** — your draft is kept on the device (reloads, a dropped connection or leaving the page never lose it), you are told when your partner answered first, you can edit your answer until they answer, send them one gentle "waiting for you" reminder a day, react to their answer with an emoji (and see theirs), get a "talk about it" follow-up that opens a love note already quoting the question, and see your streak, best streak and how often you answer together. Past days can be searched and filtered (up to a year back) and reacted to. The page checks quietly for your partner's answer and rolls over to the new question by itself at midnight UTC. Reactions and the reminder need migration 16.
- **Love notes with photos** — send a photo (pick it, paste it or drop it on the box) with or without a caption; big phone photos are resized before uploading. Photos are stored in the private bucket under your couple's folder, so only the two of you can see them (short-lived signed links), and open in a full-screen viewer with arrows, keyboard and save. Also: reply to a specific note (quoted, tap the quote to jump to it), All / Photos / Favorites tabs (Photos is a gallery), search, a "New" marker for what arrived while you were away, note ideas by mood with "Surprise me", copy text, load earlier notes, and a jump-to-latest button. Needs migration 15.
- **Couple space as a hub** — a banner in your chosen cover colors with your motto and how long you have been together ("1 year, 2 months, 3 days"), numbers with progress bars to the next monthsary and anniversary, your streak, games and wins, a **shared bucket list** (add, tick off, see each other's changes, 100-item cap), **Our journey** (day marks, monthsaries and anniversaries reached and coming), a **date idea of the day** (together, long-distance or free; one tap adds it to the bucket list), members, and an edit dialog for the name, anniversary, motto and cover. While you wait for your partner the invitation page shows three steps, share buttons for WhatsApp, Viber, Telegram, text and email, and things to do meanwhile. Motto, cover and the bucket list need migration 14.
- **A chat box while you play (long-distance)** — on a computer the conversation sits in a panel beside the game (it can be hidden; new messages are then badged and previewed); on a phone a chat box is docked at the bottom with the two latest messages, a message field and a 😊 button for emoji reactions, and tapping the messages opens the full conversation with quick replies. It is there in the waiting room, during the game and on the results screen once your partner has joined; the game's main button sits just above it, and a new question never pulls your typing out of the chat. Messages are up to 500 characters, kept for the life of the room, readable and sendable only by the room's two players (row-level security plus a server function that checks length, room state and rate). Together mode (one shared phone) has no chat. Needs migration 13; without it the room says so.
- **Polished pages** — a shared gradient hero across Home, Daily, Challenges, Calendar, Favorites, Notifications, Couple, Profile and Settings. Home announces a monthsary/anniversary happening now; Daily has progress steps, quick starters and a week strip; Challenges has levels; the Calendar shows event chips; Notifications are grouped by day with an unread filter; Settings has a section navigator; **Profile is a page to look at, not a form**: a themed cover, photo, name, mood, bio, "get to know me" details (birthday with a countdown and star sign, love language, favorites), a checklist, your stats and the badges you have earned, with editing on its own page (`/profile/edit`) and a live preview. **Partners can view each other's profile** (name, photo, bio, mood, favorites, join dates and shared stats; never the email or settings) from a "My profile / Their profile" switcher, the top-bar partner chip, the notes header and the couple page; their love language comes with ideas for how to make them feel loved. Birthdays appear on the shared calendar and Home's "coming up" list automatically. Cover, birthday, love language, mood and favorites need migration 12 (below); the rest works without it.
- **Admin panel** — manage games, categories, questions, challenges, daily questions, reports.

---

## 1. What you must provide (credentials)

PairPlay needs a **Supabase** project. Without credentials the app **does not pretend to work** — public pages render and everything else shows a "Backend not connected" screen.

| Value | Where | Notes |
|---|---|---|
| `VITE_SUPABASE_URL` | Supabase → Project Settings → API | `https://<ref>.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | same | The *anon/publishable* key. Public by design; RLS protects the data. **Never** use the `service_role` key in the frontend. |
| `VITE_SITE_URL` (optional) | your deployed URL | Used for invitation links and auth redirects. Defaults to `window.location.origin`. |

```bash
cp .env.example .env      # then fill the two Supabase values
npm install
npm run dev               # http://localhost:5173
```

## 2. Supabase setup (one time)

> **Sharing a project with other apps? That's supported.** PairPlay installs into its **own schema, `pairplay`** (plus `pairplay_private`), and its storage buckets are `pairplay-memories` / `pairplay-avatars`. It creates **nothing** in `public`, never revokes or changes grants/policies/triggers on your existing tables, and never overwrites an existing bucket. A test (`tests/db/isolation.test.js`) installs it next to a `public` schema with clashing table names (`profiles`, `notifications`, `games`) and asserts that nothing there changes.
>
> Two things are inherently shared and worth knowing:
> - **`auth.users`** — PairPlay adds one trigger (`pairplay_on_auth_user_created`) so every *new* sign-up (from any of your apps) also gets a PairPlay profile row, and the migration back-fills a profile for every *existing* user. These are harmless extra rows in `pairplay.profiles`. Auth settings (providers, redirect URLs, email templates) apply to the whole project.
> - **Realtime publication** — PairPlay's tables are added to `supabase_realtime`; yours are not touched.

1. **Create a project** (or use your existing one) at supabase.com. If it holds production data, take a backup / try it on a branch first.
2. **Run the SQL** in order (SQL Editor, or `supabase db push`): `supabase/migrations/20240101000001_core.sql` → … → `…000017_more_content_and_rotation.sql`, then `supabase/seed.sql`.
   - **Already installed migrations 1-7?** Just run **`20240101000008_bisaya_pinoy_pack.sql`**. It is additive and idempotent (safe to run twice): it adds an optional `hint` (tip) column, two categories, 11 games (~250 questions), 13 challenges and 18 daily questions, and updates `get_room_state` to return tips. If you ran an earlier draft of this migration (the one written in the Bisaya *language*), re-running this version automatically **retires** those games, challenges and daily questions (deactivates them, keeping any past results).
   - **Already installed migrations 1-8?** Run **`20240101000009_partner_gating_and_occasions.sql`** (additive and idempotent). It locks the shared space until the partner accepts (`is_couple_member` now means an *active* couple; a pending couple is only visible to its creator through the new `is_couple_participant`), adds the `monthsary` and `anniversary` challenge kinds with 12 seeded challenges, and extends reminders.
   - **Already installed migrations 1-9?** Run **`20240101000010_intimacy_games.sql`** (additive and idempotent): it adds the `Intimacy` category and the five adults-only games (132 prompts). Nothing is shown to anyone until they switch on *Show adults-only games* in the Games library or Settings.
   - **Already installed migrations 1-10?** Run **`20240101000011_longer_messages.sql`** (idempotent): love notes can now be up to **5,000** characters (was 1,000) and the message you attach when completing a challenge up to **2,000** (was 500), so a monthsary or anniversary letter fits.
   - **Already installed migrations 1-11?** Run **`20240101000012_profile_extras.sql`** (idempotent): adds optional profile columns (birthday, love language, mood, cover theme, favorites) with validation, visible only to you and your partner through the existing profile policies. Until it runs, the app keeps working and the edit page shows a note that these fields are waiting for the update.
   - **Already installed migrations 1-12?** Run **`20240101000013_room_chat.sql`** (idempotent): adds the `room_messages` table (read-only for clients, written only by `send_room_message`) and the realtime publication for it.
   - **Already installed migrations 1-13?** Run **`20240101000014_couple_space_extras.sql`** (idempotent): adds `couples.motto` and `couples.cover`, the shared bucket list (`bucket_items`, read-only for clients and written only through `add_bucket_item` / `set_bucket_item_done` / `delete_bucket_item`) and makes "erase shared data" on unlink include it. Until it runs, the couple space works without those parts.
   - **Already installed migrations 1-14?** Run **`20240101000015_notes_photos_replies.sql`** (idempotent): adds `love_notes.image_path` and `reply_to`, lets a note have an empty text only when it has a photo, and replaces `send_love_note` with a version that takes an optional photo path and reply (the photo must sit in your own couple's `notes/` folder and really exist in storage). Until it runs, notes work as before and the photo button is simply refused with a friendly message.
   - **Already installed migrations 1-15?** Run **`20240101000016_daily_extras.sql`** (idempotent): adds `daily_responses.reaction` (written only through `react_daily_answer`, which requires that you both answered), `nudge_daily_answer()` (once per 12 hours, only after you answered and before they did), and extends `get_daily_state` / `get_daily_history` with the category, the reactions and up to 365 days.
   - **Already installed migrations 1-16?** Run **`20240101000017_more_content_and_rotation.sql`** (idempotent; it only adds content that is not already there): ~376 new daily questions and ~190 new challenges, the no-repeat rotation for the daily question, the daily and weekly challenge and the monthsary and anniversary sets, a trimmed Challenges list, and the rule that only what is on show can be completed.
   > Files with the same timestamp prefix as your existing migrations can conflict in the CLI migration history. If you already use `supabase db push`, rename these files with timestamps newer than your latest migration.
3. **Expose the schema** *(required)*: Dashboard → **Project Settings → API → Exposed schemas** → add **`pairplay`** (keep `public`). Without this the API returns "schema must be one of…". With the CLI, add it to `[api] schemas` in `supabase/config.toml`.
4. **Auth → Providers**: Email is on by default. Enabling **Confirm email** is recommended (the app has a verify-email screen and resend).
5. **Auth → URL Configuration**: set *Site URL* and add `http://localhost:5173/**` plus your production URL to *Redirect URLs* (email verification and password-reset links need them). If another app already uses these settings, just *add* PairPlay's URLs.
6. **Realtime**: leave enabled. PairPlay uses *private* channels (`room:<id>`, `couple:<id>`) authorised by RLS on `realtime.messages` (policies `pairplay_realtime_*`, created by migration 7). The game still works through polling if the socket is blocked.
7. **Make yourself an admin** (roles can only be set with SQL / service role, never from the app):
   ```sql
   update pairplay.profiles set role = 'admin' where id = (select id from auth.users where email = 'you@example.com');
   ```
8. **Account deletion** (optional but recommended): deploy the Edge Function that keeps the service role server-side:
   ```bash
   supabase functions deploy delete-account
   ```
   It deletes the user from `auth.users` — which is **shared with your other apps**. Remove or gate this function if users of your other app must not be able to delete their whole account from PairPlay.

## 3. Deploy

`vercel.json`, `netlify.toml` and `public/_redirects` already provide the SPA fallback, long-term asset caching and security headers.

- **Vercel**: import the repo → framework *Vite* → add the env vars → deploy.
- **Netlify**: build `npm run build`, publish `dist`, add the env vars.

- **GitHub Pages** (`https://<user>.github.io/pairplay/`): the included workflow (`.github/workflows/deploy.yml`) runs the tests, builds with `VITE_BASE=/pairplay/`, writes a `404.html` SPA fallback (Pages has no rewrite rules, so deep links like `/pairplay/room/ABC123` work) and deploys.
  1. Repo → **Settings → Pages → Source: GitHub Actions**.
  2. Repo → **Settings → Secrets and variables → Actions → Variables**: add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (the anon key is public by design; never add the `service_role` key). Without them the site deploys but shows the "Backend not connected" screen.
  3. In Supabase → Auth → URL Configuration add `https://<user>.github.io/pairplay/**` to *Redirect URLs*.
  4. Push to `main` (or run the workflow manually). If your repo isn't named `pairplay`, change `VITE_BASE` and `VITE_SITE_URL` in the workflow.
  Building locally in **Git Bash on Windows**? Prefix with `MSYS_NO_PATHCONV=1` so `/pairplay/` isn't rewritten to a Windows path.

Add the production URL to Supabase *Redirect URLs* (step 5 of the Supabase setup).

---

## 4. How multiplayer works (the important part)

**PostgreSQL is the single source of truth.** The browser never writes game tables and never computes scores.

```
 Browser A ─┐                                   ┌─ Browser B
            │  RPC (submit_answer, advance…)    │
            ▼                                   ▼
      ┌──────────── Supabase / PostgreSQL ────────────┐
      │ SECURITY DEFINER functions:                    │
      │  • identify caller from the JWT                │
      │  • check room membership / seat / turn         │
      │  • lock the room row (FOR UPDATE)              │
      │  • validate input & state transition           │
      │  • compute scores                              │
      └───────────────┬────────────────────────────────┘
                      │ Realtime: postgres_changes + presence + broadcast
                      ▼
        clients re-fetch the authoritative snapshot (get_room_state)
```

- **Engines** (`games.engine`): `match_choice`, `trivia`, `guess_subject`, `compare_judge`, `open_share`, `truth_dare`, `profile_quiz`. Content is database-driven.
- **Hidden answers**: other players' answers are excluded from `get_room_state` and blocked by RLS until the round is revealed (profile quizzes hold everything back until the end). Correct trivia answers live in a separate table clients can't read.
- **Duplicates / races**: `unique(round_id, player_id)`, idempotent RPCs (`already_answered`, `advance_round(from_round_no)` is a no-op for the second caller), per-room row locks.
- **Timeouts & abandonment**: `deadline_at` per round; any client may call `resolve_timeout` once it passes. Rooms expire after 3 h of inactivity.
- **Reconnection**: reopen the room link → `join_room` is idempotent → snapshot restores the state. The client polls while the socket is down and re-syncs on focus / network return.
- **Together mode** uses the *same* engine: the guest seat is a player row controlled by the host's account.
- **Skipping is always free** (`skip_round`, Truth/Dare skip): no points lost, answers stay hidden.
- **Rate limiting**: invitation guesses, room creation/joins and love notes are rate-limited in SQL.

## 5. Security & privacy summary

- Row Level Security on every table (all in the isolated `pairplay` schema); least-privilege grants (clients can't `INSERT/UPDATE` game, score, couple-membership or notification tables; profile updates are limited to name, photo, bio and the optional extras so **`role` can't be escalated**, and the mood timestamp is set by a trigger so it can't be forged).
- Couple data (notes, memories, answers, events) is readable only by active members. Daily answers reveal only once *you* have also answered. Unlinking archives shared data out of reach — or erases it on request (photos included).
- Invitation codes: 8 unambiguous characters from a CSPRNG, single use, 48 h expiry, revocable, rate-limited, joiner must confirm.
- The `pairplay-memories` bucket is private (signed URLs, 8 MB, images only). `pairplay-avatars` is public-read — documented in the Privacy Policy.
- Internal functions live in an unexposed schema (`pairplay_private`); the service-only `admin_prepare_account_deletion` is callable only by `service_role`.
- No secrets in the frontend. Admin routes are hidden *and* enforced by RLS.

## 6. Testing

```bash
npm test            # 103 tests: database (RLS + engine, real Postgres via PGlite) + unit
npm run test:db     # only the database tests
npm run test:e2e    # 78 browser scenarios (needs Google Chrome; set CHROME_PATH if not auto-found)
```

- **Database tests** (`tests/db`) run the *real migrations and seed* on PGlite (Postgres compiled to WASM) with the real `authenticated`/`anon` roles and RLS: pairing, invitation expiry/rate-limits, cross-couple isolation, privilege escalation attempts, every game engine end-to-end, hidden answers, duplicates, timeouts, Together mode, streaks, milestones, reminders, storage policies, the partner-accepted lock, and monthsary/anniversary challenge seasons.
- **E2E** (`tests/e2e`) builds the real app and drives it in Chrome with **two isolated browser sessions** (separate "devices") through the real UI. Supabase HTTP calls are intercepted and answered by the *real SQL functions* in PGlite under the caller's identity — so the game logic and RLS being exercised are the production ones. Screenshots land in `tests/e2e/screenshots/`.

Coverage of the 15 required scenarios: register/login redirect guard, couple creation, invitation join, shared room, synchronized questions, private answers, correct scores, room authorization, reconnect, Together mode without a 2nd account, private memories, cross-couple isolation, mobile + desktop (390 px / 1280 px, no horizontal scroll), expired invitations, duplicate answers — each is asserted in the DB and/or e2e suites.

### ⚠️ What has *not* been verified here (be honest with yourself before launch)

- **Against a live Supabase project**: the real Realtime websocket (postgres_changes / presence / broadcast, private-channel authorization), Supabase Auth flows (email verification, password-reset emails), Storage uploads, and the `delete-account` Edge Function. The code follows the documented APIs and the e2e harness proves the polling fallback, but you should smoke-test these once on a real project (two browsers, two accounts).
- **Browsers**: tested in Chrome only. Firefox, Safari (iOS) and Edge are not tested, though no browser-specific APIs are used beyond standard ones (Web Audio, Clipboard with fallback, Web Share when available).
- PGlite is single-connection, so true parallel `FOR UPDATE` contention is covered by design, not by a parallel test.
- Privacy Policy / Terms are plain-language templates; have them reviewed for your jurisdiction.

## 7. Bisaya flavor & content notes

- The pack captures Visayan **behavior and culture** (fiesta, videoke, lechon, family-first values, pasalubong, harana, island trips), **in English**. A few local words appear naturally and are explained by short tips.
- `game_questions.hint` holds the optional tip; admins can edit it in the question editor. Players can hide tips in **Settings**.
- Please skim the content (`supabase/migrations/…000008…`) for anything that doesn't match how *your* family or region would say or do it, and double-check the trivia facts. Cultural details vary by province.
- Emoji choice: flag emoji don't render on Windows, so 🌴 is used instead of 🇵🇭.

## 8. Design notes

- Palette tokens live in `tailwind.config.js`. Two small, deliberate WCAG adjustments: secondary text `#77738B` → `#6F6B84` (4.28:1 → 4.80:1 on the page background), and gradients behind white text start at Purple-600 / end at Pink-600 so contrast stays ≥ 4.5:1. The brand Purple `#8B5CF6` and Soft Pink `#F472B6` remain the accent colors.
- Accessibility: skip link, labelled controls, visible focus, ARIA tabs/dialog/menu/radiogroup, `aria-live` status messages, `prefers-reduced-motion` honored (CSS + Framer Motion), keyboard-operable dialogs with focus trap.
- Performance: route-level code splitting, vendor chunks, lazy images.
- PWA: a web manifest is included (installable shell). No service worker, to avoid stale-cache surprises; add one if you want offline support.
- Streak: gaps of **one** missed day are forgiven; losing a run only resets "current", never "best".
- Days are UTC so both partners share the same "today".
- Deleting your account removes your data; if you *created* the couple space, its shared content is deleted with it (privacy-first erasure).

## 9. Project structure

```
src/
  components/{common,layout,dashboard,games,multiplayer,couple,forms}
  pages/{public,auth,dashboard,games,challenges,memories,notes,calendar,profile,admin}
  contexts/   Auth · Couple (pairing + presence) · Notifications · Settings · Toast
  hooks/      useRoom (realtime sync) · useAsync · useFavorites …
  services/   supabase · auth · games · multiplayer · couples · storage · admin
  utils/      validation (Zod) · scoring · codes · dates · sound (Web Audio) · confetti …
  routes/ data/ styles/ assets/
supabase/
  migrations/ (17 files)   seed.sql   functions/delete-account
tests/{db,unit,e2e}
```

## 10. Useful commands

| | |
|---|---|
| `npm run dev` | dev server |
| `npm run build` / `npm run preview` | production build / preview |
| `npm test` | database + unit tests |
| `npm run test:e2e` | browser end-to-end tests |
