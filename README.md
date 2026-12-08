# GymSimu Beta – Cergyius Gym

[Play GymSimu V2 in your browser](https://pokemoneur.github.io/Gym-simu-V2/).

If the page has not been published yet, open the repository's **Settings → Pages** and set **Source** to **GitHub Actions**. The workflow in `.github/workflows/pages.yml` publishes the game whenever a change is pushed to `main`.

Each account starts with three empty save slots. Choose **Create Account** or **Sign In** to keep progress private to your account and sync it across devices. The first sign-in for the owner account can import saves already stored by this game in the same browser. Other accounts start blank. Use the in-game export option for an additional backup.

The browser client uses a Supabase publishable key with row-level security. Passwords are handled by Supabase Auth and are never stored in the game database. Database schema: [`supabase/migrations/202611160001_gym_users_and_saves.sql`](supabase/migrations/202611160001_gym_users_and_saves.sql).

This game is separate from Remind-er.

## GymSimu V2 Ground gym views

Ground-type gyms use the supplied three-view reference: the entrance image is the resting gym page, the overhead image opens the early layout editor, and the angled battle image is used during official Gym battles only. Menus, actions, and stats remain in the standard dashboard. The scene now carries the day, funds, Poké Ball count, and official record, with Actions and Pokémon roster tabs over the artwork. A perspective transition animates between the resting room and layout editor. The layout editor stores finish and lighting preferences; its full placement tools are planned for a later iteration. Other gym types keep the standard dashboard without these Ground gym views.
