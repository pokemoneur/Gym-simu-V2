# GymSimu Beta – Cergyius Gym

[Play GymSimu V2 in your browser](https://pokemoneur.github.io/Gym-simu-V2/).

If the page has not been published yet, open the repository's **Settings → Pages** and set **Source** to **GitHub Actions**. The workflow in `.github/workflows/pages.yml` publishes the game whenever a change is pushed to `main`.

Each account starts with three empty save slots. Choose **Create Account** or **Sign In** to keep progress private to your account and sync it across devices. The first sign-in for the owner account can import saves already stored by this game in the same browser. Other accounts start blank. Use the in-game export option for an additional backup.

The browser client uses a Supabase publishable key with row-level security. Passwords are handled by Supabase Auth and are never stored in the game database. Database schema: [`supabase/migrations/202611160001_gym_users_and_saves.sql`](supabase/migrations/202611160001_gym_users_and_saves.sql).

This game is separate from Remind-er.

## GymSimu V2 Ground gym views

G2 is a separate Blender-built 14 m × 14 m × 5 m ground gym with a fixed central battlefield. Its editable scene is `ground-gym-g2.blend`; the Three.js model is `ground-gym-g2.glb`. The Blender scene contains named architecture, battlefield, decor, and lighting collections plus resting and overhead cameras. In GymSimu, the resting and overhead controls move around the same 3D room; the separate battle-angle view has been removed. `g2-preview.html` is a standalone preview page for the same live model.

The G1 resting reference is packed in the G2 Blender file for comparison, and the game renders the 3D geometry. Run `make-ground-gym-g2.py` with Blender 5.3 to regenerate the G2 model and resting-angle preview. The older ground-gym files remain as the G1 checkpoint and the git tag `G1` points to the G1 version. The Three.js runtime remains bundled locally, so the arena does not depend on a CDN. Other gym types keep their existing dashboard.
