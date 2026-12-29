# Highbrow

A personal open-source intelligence dashboard that runs entirely in your browser: a 3D globe with live layers, a star map, a link-graph investigator and a Fusion Center. No server and no build step.

## Put it online

1. Get this code onto the `main` branch.
2. In the repository: **Settings → Pages → Source: GitHub Actions**.
3. **Actions → Refresh data and publish → Run workflow**. The first run also downloads the cell-tower map, so it takes longest.

After that it refreshes itself every hour. GitHub pauses scheduled runs after 60 days without a commit; press **Enable workflow** in the Actions tab to start them again.

To run it on your own computer: `python3 -m http.server 8123`, then open <http://localhost:8123>.

## What is in it

| Part                      | What it does                                                                                                                                                                                                                                                                                                                     |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **World and its modules** | Surveillance cameras, licence plate readers, traffic cameras, cell towers, police technology, quakes, fires, weather, satellites, undersea cables, outages, censorship, ports, aid, military aircraft and more. Boards below the map add routes that pass fewer plate readers, outage charts, shipping, contracts and outbreaks. |
| **Astro**                 | The solar system and night sky for any date, spacecraft, asteroids and a deep-space gallery.                                                                                                                                                                                                                                     |
| **Investigate**           | A link graph with about 30 public lookups, step-by-step searches, case files, reports, geolocation, sun and shadow, photo forensics and an evidence room.                                                                                                                                                                        |
| **Fusion Center**         | Collects 11 feeds, shows what is new, what names the same thing, and what matches your watch words.                                                                                                                                                                                                                              |

## Live or copied

Many sources let any web page read them, so those are live. Others refuse, or are too large. GitHub fetches those on a schedule (`scripts/build-data.mjs`) and stores a copy with the site. Every copy shows its age; **Fusion Center → Sources** lists them all and whether they work.

## Optional extras, in Settings

- **Claude API key.** Written briefings, graph analysis and free questions. It is your own key and you pay for its use. It stays in your browser and goes only to Anthropic. The model needs an account with 30-day data retention, and a declined question is passed to another Claude model. Do not type keys into a copy of this site that you do not control.
- **Relay.** `relay/worker.js` is a small Cloudflare Worker for sources that refuse web pages: live military aircraft, three months of world news and certificate history. Put your site's address in `ALLOW_ORIGIN` first.
- **Shodan key.**

Cases, evidence and settings are saved in your browser only. Clearing the browser's data deletes them, so export what matters.

## Limits

- Live ship positions and most live aircraft need a paid or registered feed. They are listed as "Not connected yet"; nothing is made up in their place.
- Cameras and plate readers are mapped by volunteers. An empty road on the map is not proof that there are none, and a quiet route is quieter, not invisible.
- Matches by name are marked as such. Check that it is the right person or company before you rely on one.
- Lookups send the thing you search for to the named source.

Use it for public information and lawful purposes. It does not look up private people's homes or phone owners.

## Tests

`npm i --no-save playwright && npx playwright install chromium && node tests/smoke.mjs` opens every screen with outside sources switched off.

## Data credits

OpenStreetMap contributors (ODbL; includes DeFlock plate readers and cameras), OpenFreeMap, OpenMapTiles, Esri and Maxar imagery, NASA (GIBS, FIRMS, JPL, Images), NOAA, USGS, Smithsonian GVP, GDACS, WHO, UNHCR, UN OCHA, IFRC, World Bank, EFF Atlas of Surveillance (CC BY), OpenCelliD (CC BY-SA), TeleGeography Submarine Cable Map (CC BY-SA), NYC DOT, Caltrans, TfL, Austin, Fintraffic, IMF PortWatch, GDELT, OONI, IODA, CelesTrak, adsb.lol (ODbL), Wikidata, GLEIF, SEC, USAspending, OFAC, UN Security Council, ICIJ, Have I Been Pwned, ransomware.live, abuse.ch, WRI Global Power Plant Database (CC BY), Safecast, d3-celestial, Natural Earth, OurAirports, GeoNames, and the news sites named on each item. Library licences are in `vendor/LICENSES.txt`.
