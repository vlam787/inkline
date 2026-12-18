# Putting INKLINE online

Two free services:

- **GitHub Pages** hosts the game, so anyone can play it from a normal link with no account.
- **Supabase** stores the leaderboard.

Setup takes about 15 minutes. You can do Part 1 on its own: the game works without the leaderboard and shows it as "not set up".

## Part 1: the game on GitHub Pages

1. Make a free account at <https://github.com>. You'll need to verify your email.
2. Create a new **public** repository, for example `inkline`. Public is required for free GitHub Pages.
3. Upload the game files into the repository:
   - `index.html` and the empty `.nojekyll` file
   - the whole `src` folder
   - `tests`, `tools`, `supabase.sql`, `package.json` and this file are optional. They don't affect the game.
4. In the repository, go to **Settings → Pages**. Under **Build and deployment**, choose **Deploy from a branch**, pick branch **main** and folder **/ (root)**, then click **Save**.
5. Wait a minute or two. The game will be at `https://<your-username>.github.io/inkline/`. Send that link to your friends.

On its own website the game captures the mouse properly. The mouse stays locked inside the game while you play and is only free on the pause menu or other menus.

## Part 2: the leaderboard on Supabase

1. Make a free account at <https://supabase.com> and create a **New project**. Any name and region will do, and you can pick any database password; the game never uses it.
2. When the project is ready, open **SQL Editor → New query**, paste in all of `supabase.sql`, and click **Run**. This creates a `runs` table with these rules:
   - Anyone can read the board and post a run. Nobody can edit or delete runs through the game.
   - Only the 15 real stages are accepted.
   - Names can be at most 16 characters: letters, numbers, spaces, `-` and `_`.
   - Impossibly fast times are refused. The cut-off is half of the stage's Ace time, minus whatever its bonus targets could take off.
3. Open **Project Settings → API** (on some projects this is **Data API**, or **API Keys**) and copy two values:
   - the **Project URL**, which looks like `https://abcdefgh.supabase.co`
   - the **anon** (or **publishable**) key. **Never** use the `service_role` or secret key.
4. Put both values in `src/online-config.js`:

   ```js
   export const ONLINE = {
     supabaseUrl: 'https://abcdefgh.supabase.co',
     supabaseKey: 'your-anon-key',
   };
   ```

5. Upload the changed `src/online-config.js` to the GitHub repository. Pages updates by itself in a minute or two.

The anon key is designed to be public, and anyone who opens the game can see it. The database rules from step 2 limit what it can do.

## How the leaderboard works in game

- The first time you set a new best on a stage, the results screen asks for your name. You can also set it under **Leaderboards** in the main menu.
- From then on, every new personal best is posted automatically, along with its medal, top combo rank and best combo.
- Each stage's board shows the 10 fastest players, with only each player's best time.
- Each posted best also carries its ghost. Click **Race** next to a player to play that stage against their ghost, with their name over its head. Retries keep the same rival; picking the stage from the main menu goes back to your own ghost.

## Things to know

- **Cheating:** the database checks that every time is believable, but a determined person could still post a fake run. If that happens, delete the row in Supabase: **Table Editor → runs**.
- **Moderation:** bad names can be deleted the same way.
- **Free plan pausing:** Supabase pauses free projects after a week with no activity. If the board says "offline", open the Supabase dashboard and click **Restore**.
- **Updating from an older version:** if you ran `supabase.sql` before ghosts were added (v2.4), run the new `supabase.sql` again so the table can store ghosts. Runs posted before then have no Race button.
- **After adding or renaming stages:** run `node tools/make-sql.mjs`, then run the new `supabase.sql` in Supabase again. It's safe to re-run.
