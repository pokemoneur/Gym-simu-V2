# GymSimu Beta – Cergyius Gym

[Play GymSimu V2 in your browser](https://pokemoneur.github.io/Gym-simu-V2/).

If the page has not been published yet, open the repository's **Settings → Pages** and set **Source** to **GitHub Actions**. The workflow in `.github/workflows/pages.yml` publishes the game whenever a change is pushed to `main`.

Each account starts with three empty save slots. Choose **Create Account** or **Sign In** to keep progress private to your account and sync it across devices. The first sign-in for the owner account can import saves already stored by this game in the same browser. Other accounts start blank. Use the in-game export option for an additional backup.

The browser client uses a Supabase publishable key with row-level security. Passwords are handled by Supabase Auth and are never stored in the game database. Database schema: [`supabase/migrations/202611160001_gym_users_and_saves.sql`](supabase/migrations/202611160001_gym_users_and_saves.sql).

This game is separate from Remind-er.

## GymSimu V2 Ground gym views

G2 is a separate Blender-built 14 m × 10 m × 4.2 m ground gym with a fixed central battlefield. Its editable scene is `ground-gym-g2.blend`; the web-ready Three.js model is `ground-gym-g2.glb`, generated from the room-building script supplied for G2. The model includes named floor, wall, court, banner, furniture, and plant parts so the G2 editor can recolor and show/hide features. The resting and overhead controls physically move the camera through that room; the supplied resting and overhead reference art stays at the two endpoints. `g2-preview.html` previews the same model and camera movement.

Run `make-ground-gym-g2.py` with Blender 5.3 to regenerate the G2 `.blend` and `.glb`. The older ground-gym files remain as the G1 checkpoint and the git tag `G1` points to the G1 version. The Three.js runtime remains bundled locally, so the arena does not depend on a CDN. Other gym types keep their existing dashboard.
