# GymSimu Beta – Cergyius Gym

[Play GymSimu V2 in your browser](https://pokemoneur.github.io/Gym-simu-V2/).

If the page has not been published yet, open the repository's **Settings → Pages** and set **Source** to **GitHub Actions**. The workflow in `.github/workflows/pages.yml` publishes the game whenever a change is pushed to `main`.

Each account starts with three empty save slots. Choose **Create Account** or **Sign In** to keep progress private to your account and sync it across devices. The first sign-in for the owner account can import saves already stored by this game in the same browser. Other accounts start blank. Use the in-game export option for an additional backup.

The browser client uses a Supabase publishable key with row-level security. Passwords are handled by Supabase Auth and are never stored in the game database. Database schema: [`supabase/migrations/202611160001_gym_users_and_saves.sql`](supabase/migrations/202611160001_gym_users_and_saves.sql).

This game is separate from Remind-er.

## GymSimu V2 Ground gym views

G2 is a separate Blender-built ground gym with a fixed central battlefield. Its original editable scene remains `ground-gym-g2.blend`; the higher-detail web arena is `models/Pokemon_Gym_Arena_WebGame.glb`, loaded by `GymArenaLoader.js`. The GLB includes packed floor, battle-court, banner, and screen textures. The game uses one persistent 3D room and two camera views: a doorway resting view and an elevated editor view. There is no separate battle camera in this version. `g2-preview.html` previews the same room and views.

In the editor, players can change room, wall, ceiling, court, marking, border, accent, banner, and lighting colors/material finishes; show or hide plants, banners, and seat groups; drag and rotate grouped furnishings; buy and place chairs, tables, plants, and trophies; and reset built-in furniture to the original template. Placement is grid-snapped, stays within room bounds, and keeps the central battlefield clear. The editor saves its color, material, visibility, inventory, and furnishing transforms in the existing gym save data.

`GymArenaLoader.js` reads the packed GLB textures directly and keeps G2 on the locally bundled Three.js r187 runtime. The Blender source is `scripts/blender/pokemon_gym_arena_studio.py`; its Studio panel can rebuild the arena and export a browser-ready GLB. The older ground-gym files remain as the G1 checkpoint and the git tag `G1` points to the G1 version. Other gym types keep their existing dashboard.
