# GymSimu Beta – Cergyius Gym

[Play GymSimu V2 in your browser](https://pokemoneur.github.io/Gym-simu-V2/).

If the page has not been published yet, open the repository's **Settings → Pages** and set **Source** to **GitHub Actions**. The workflow in `.github/workflows/pages.yml` publishes the game whenever a change is pushed to `main`.

Each account starts with three empty save slots. Choose **Create Account** or **Sign In** to keep progress private to your account and sync it across devices. The first sign-in for the owner account can import saves already stored by this game in the same browser. Other accounts start blank. Use the in-game export option for an additional backup.

The browser client uses a Supabase publishable key with row-level security. Passwords are handled by Supabase Auth and are never stored in the game database. Database schema: [`supabase/migrations/202611160001_gym_users_and_saves.sql`](supabase/migrations/202611160001_gym_users_and_saves.sql).

This game is separate from Remind-er.

## GymSimu V2 Ground gym views

Ground-type gyms use a Blender-built, Three.js-rendered room restyled from the supplied cool blue-gray and scarlet arena artwork. The resting photo uses the supplied image directly; the overhead editor preview is rendered from the matching Blender room. Switching between them animates the camera through the same room, with the editor changing floor and wall finishes, lighting, furniture, and banners while the dimensions and battle court stay fixed. The editable source is `ground-gym.blend`, built by `make-ground-gym.py`; its browser model is `ground-gym.glb`. The source artwork is packed into the Blender project. The Three.js runtime is bundled as `three.module.js` and `three.core.js` with its MIT license in `THREE-LICENSE`, so the arena does not depend on a CDN. Menus, actions, gym standing, and the trainer card remain part of the standard dashboard. Other gym types keep their existing dashboard.
