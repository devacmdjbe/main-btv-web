# Brahmins TV — Main Website UI

This repository contains the public-facing Brahmins TV website interface: homepage, TV player, static information pages, styles, scripts and non-news brand assets.

- Repository: `devacmdjbe/main-btv-web`
- Purpose: main website UI and Cloudflare Pages staging deployment at `beta.brahminstv.com`.
- Production news core remains in `devacmdjbe/brahmins-tv-website`; this UI repository does not contain news APIs, workers, schedulers, automation workflows, editorial tools or news administration code.
- Links to production news destinations, where present, point to `https://brahminstv.com`.

This is a static HTML/CSS/JavaScript site intended for Cloudflare Pages. Keep the production domain `brahminstv.com` and `www.brahminstv.com` attached to their existing production deployment; this repository is for the beta staging hostname only.
