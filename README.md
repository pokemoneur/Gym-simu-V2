# GymSimu Beta – Cergyius Gym

[Play GymSimu in your browser](https://pokemoneur.github.io/gymsimu-play/).

Each account starts with three empty save slots. Choose **Create Account** or **Sign In** to keep progress private to your account and sync it across devices. The first sign-in for the owner account can import saves already stored by this game in the same browser. Other accounts start blank. Use the in-game export option for an additional backup.

The browser client uses a Supabase publishable key with row-level security. Passwords are handled by Supabase Auth and are never stored in the game database. Database schema: [`supabase/migrations/202611160001_gym_users_and_saves.sql`](supabase/migrations/202611160001_gym_users_and_saves.sql).

This game is separate from Remind-er.

## GymSimu V2 Ground gym views

Ground-type gyms now have three room views in the standard dashboard: a decorated entrance view, an overhead room editor, and a battle presentation. Real battles use the dedicated indoor arena. The editor lets you choose floor and wall finishes, adjust lighting, and reposition decorations while keeping the room dimensions and central battlefield fixed. Room choices are stored in the save. Other gym types continue to use the standard dashboard without these Ground gym controls.
