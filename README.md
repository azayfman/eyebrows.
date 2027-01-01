# Highbrow

A personal open-source intelligence dashboard that runs entirely in your browser: a 3D globe with live layers, a star map, a link-graph investigator and a Fusion Center. No server and no build step.

**Live site: <https://azayfman.github.io/eyebrows./>**. The dot before the last slash belongs to the address. Some apps cut it off when they turn an address into a link, so test a link after you share it.

## How it is published

Every change on the `main` branch is tested and then published by **Actions → Refresh data and publish**. A change that fails a test is not published: the site stays on the version before it and goes on with fresh data. Nothing needs to be set up again.

- To publish now: open that action and press **Run workflow**. To fetch a source early, write its name in the box, for example `fires, news`, or `all`.
- **How fresh the copies are.** News, fires, calls and the like are meant to be fetched once an hour. GitHub starts only a few of the runs that are planned, though: without the clock below a copy is often five to ten hours old. The site shows the age of every copy.
- A source that fails keeps its older copy. When one keeps failing (three times its interval, at least a day), the job opens an issue here called “Some sources have stopped refreshing”, and closes it when all is well again. It does the same for code that fails its tests, for a site that grows too large, and for timers that are about to stop. GitHub sends you a mail for each.
- **Actions → Other browsers** runs the same tests in the engines behind Safari and Firefox. It never holds up publishing.
- **Actions → Weekly checks** looks every Tuesday at what nobody would notice otherwise: whether the tests will still pass in 60 and 400 days, whether the sources that the page asks itself still answer, and whether a library has a known fault or a newer version. It changes nothing. What it finds becomes an issue here, and the issue closes itself when all is well.
- GitHub switches timers off after 60 days without a change of the code. From day 45 on an issue tells you when that will be and what to press.

### A real clock

One setting, made once, turns “a few times a day” into “every hour”. It is free and needs no other account:

1. On the page of this repository open **Settings → Environments → New environment** and call it `hourly`.
2. Tick **Wait timer**, type `55` and press **Save protection rules**.
3. Open **Actions → Keep the data fresh** and press **Run workflow**.

From then on each check asks GitHub to wake the next one after 55 minutes. No machine runs while it waits. To stop it, delete the environment.

### Your own copy

Put the code on `main` of another repository, choose **Settings → Pages → Source: GitHub Actions**, then run the action once. The addresses inside the site follow the name of the repository by themselves.

### An address without the dot

The address ends with a dot because the repository is called `eyebrows.`. Only its owner can change that, in five minutes:

1. Save a copy of each case first (Investigate, **Save a copy**). They should stay, because the browser keeps them for `azayfman.github.io` as a whole, but a copy costs nothing.
2. On the page of the repository open **Settings → General → Repository name**, type a name without a dot, for example `highbrow`, and press **Rename**.
3. Open **Actions → Refresh data and publish** and press **Run workflow**. A few minutes later the site is at `https://azayfman.github.io/highbrow/`, and the old address no longer works. Change it at the top of this page too.
4. On a phone delete the old icon from the home screen and add the new address. An icon has a storage of its own on an iPhone, so open the saved cases there.

## On your own computer

`npm start` (or `python3 -m http.server 8123`), then open <http://localhost:8123>. The files in `data/` are as old as your last download of the code. `node scripts/large.mjs get` fetches large pictures that are kept outside of Git, if there are any. `npm run data` fetches new ones; it takes several minutes the first time and also makes the cell-tower map, which is not in the repository.

## What is in it

The box at the top finds everything by name: places and airport codes, map layers, screens, boards, planets and stars, lookups and settings. A website, an address or a company typed there goes straight to the right lookup. The key `/` puts the cursor into it. **Help** beside it has ten things to try, what each part is for, what the marks mean and the keys. A place you look up in one part is offered in the others.

| Part                      | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **World and its modules** | Surveillance cameras, licence plate readers, live traffic cameras (many with video), cameras in parks, at volcanoes and at sea, phone cells, police technology, quakes, fires, weather, new satellite photos and radar pictures (up close, often only days old), satellites, undersea cables, outages, censorship, ports, aid, military aircraft, the front line in Ukraine, where satellite navigation is disturbed, live trains in the US, Canada and Finland, airport delays, no-fly zones, volcano alerts and military sites in the US, radio stations that keep playing while you use the rest of the app, photos taken along streets, and more. Boards below the map add routes that pass fewer plate readers, outage charts, shipping, government contracts of the US, the EU and the UK, and outbreaks. Up close the map leans over and shows mountains and buildings in 3D; the 3D button lays it flat. |
| **Crime**                 | A section of the map with two lists. _Near a place_: type a place or press Near me, and see the crimes and emergency calls that the police or the city has published around it, newest or closest first, of the last 24 hours, 7, 30 or 90 days. _Happening now_: the emergency calls of the last hour, 6 or 24 hours from every service that publishes them live, with filters for guns and weapons, fires, crashes and more. It covers 98 cities, counties, regions and countries, most of them in the United States and Canada, and England, Wales and Northern Ireland; a tab lists them all.                                                                                                                                                                                                                                                                                                                |
| **Cameras**               | Type a city, an address or an area, or press Near me, and the closest public cameras come up, those with live video first. The search also knows parks, roads (I-95) and the names of cameras. On a computer the videos on screen start by themselves (this can be switched off; on a phone it is off at first), and they stop when nothing was touched for ten minutes. Each camera can fill the screen, be kept with a star under My cameras, be saved to a case or be shown on the map, and the address in the browser keeps the place. Back goes to the place before it, and a list stands where it was left.                                                                                                                                                                                                                                                                                                |
| **Astro**                 | The solar system and night sky for any date, spacecraft, asteroids and a deep-space gallery. _Universe_ is a place to fly through at true sizes and distances: planets and moons, satellites, asteroids and comets, millions of stars and galaxies, nebulae, black holes, and the oldest light. W A S D and the mouse on a computer, fingers on a phone. What nobody has seen yet is made up to fit what is known, and says so.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **Investigate**           | A link graph with 58 public lookups, everything the app knows around a place, step-by-step searches (such as every site a website connects to, with a branch for each kind of link), case files, reports, geolocation (also from shadows), photo forensics (camera data, signs of editing, and the text, number plates and QR codes in a picture), an evidence room, and a directory of some 850 other tools. Results appear as each source answers; a slow one is named and can be left out or asked again.                                                                                                                                                                                                                                                                                                                                                                                                     |
| **Fusion Center**         | Collects 12 feeds, groups the headlines into stories, shows what is new and what matches your watch words, and answers questions about them for free. While Highbrow is open the words are looked for on every screen, and the button shows how many matches are new. Each item can be saved to the case. With a Claude key you can ask further, with the price on the button; the last 30 briefings and the last conversation stay.                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |

## Live or copied

Many sources let any web page read them, so those are live. Others refuse, or are too large. GitHub fetches those on a schedule (`scripts/build-data.mjs`) and stores a copy with the site. Every copy shows its age; **Fusion Center → Sources** lists them all and whether they work.

## Optional extras, in Settings

- **Claude API key.** Written briefings, graph analysis and questions in your own words. It is your own key and you pay for its use; the price stands on each button before you press it, and the exact use below each answer. It goes only to Anthropic, together with the question and the graph or feed it is about. Settings offers three strengths: “Best” needs an account with 30-day data retention, and a question that the two stronger ones decline is passed to another Claude model. For an answer Claude may look things up in this app, at most eight times: what was collected, layers of the map around a place, reported crimes and some public registers. Each step is shown, and you are asked before a name goes to another website. This can be switched off in Settings.
- **Relay.** `relay/worker.js` is a small Cloudflare Worker for sources that refuse web pages: live aircraft, three months of world news and what the California Highway Patrol is busy with. The file starts with the steps. Set a password for it, or others can use up your free allowance.
- **Shodan key.**

Keys are forgotten when the tab closes unless you choose to keep them. Every GitHub Pages site of one account shares one web address, so a key kept without a lock can be read by any other site you publish there. Choose **locked with a passphrase** to keep one safely. Do not type keys into a copy of this site that you do not control.

## What the sources see

Every source that is asked sees the internet address of your connection, as with any website, and the web address of this site. The browser adds that line by itself (it is called _Origin_), and no page can leave it out. On GitHub Pages it is `https://<account>.github.io`, so a service that is asked about a website, a company or an e-mail address can tell whose site asked. Nothing else is sent along: no page address, no cookies.

A neutral address cures this, and gives the site a storage of its own that no other site of the account can read:

1. Make a backup first (Settings → Save everything to a file). What is stored belongs to the old address and does not move by itself.
2. Make a free GitHub organisation with a name that says nothing about you, and move the repository there (**Settings → General → Transfer ownership**). The site then lives at `https://<organisation>.github.io/…`. A domain of your own does the same (**Settings → Pages → Custom domain**).
3. Change the address in the link preview of `index.html`, open the site at its new address and load the backup.

## Where your work is stored

Cases, evidence and settings are saved in your browser only, on that one device. Clearing the browser's data deletes them, so export what matters. As long as you do not lock them, whoever uses that browser can read them, and so can any other site at the same web address. Keys and cases have a lock each, both in Settings:

- **Keys:** choose "Keep them, locked with a passphrase" under "Keeping the keys". It locks the keys only.
- **Cases and evidence:** choose a passphrase under "A lock for your cases". From then on they are stored sealed (AES-GCM, 256 bits; PBKDF2 with 600,000 rounds), and Investigate asks for the passphrase. What can still be seen is how many there are, how large they are, and their case numbers, which hold the day a case was started. You also get a spare code: write it down. Without the passphrase and without the code nobody can open the cases again, so save everything to a file first. That file is not locked. Settings, watch words and briefings are not locked either.

What is open closes again with the tab, after four hours without a touch, or when you press "Lock the keys now" or "Lock my cases now". A lock protects what is stored. A site at the same address that was built to attack Highbrow could still change the app itself, so use an address that nothing else uses, as described above, and lock the device too.

- **The address is the view:** the address of the page always says what the map shows: the place, how close it is, the layers and what is chosen. So a bookmark brings it back, a link opens the same on your phone, and the Back button leads to the place you looked at before. The bookmark button on the map copies the link and keeps views under a name. Where you are yourself is left out, unless you copy such a link there.
- **What is near:** a place you search or choose on the map gets a card with the weather, the clock, when the satellite photo was taken, and what the app knows nearby: crimes, cameras, plate readers, earthquakes, warnings and more, each one press from the map. With “Save data” on it waits for a button.
- **Routes:** “Plan a route” under Map, Surveillance compares ways to drive and takes the one that passes the fewest plate readers that volunteers have mapped. It gives the turns, opens in Google Maps or Apple Maps, and saves a GPX file for a navigation app.
- **Everything in one file:** "Save everything to a file" in Settings (and "Save everything" on the graph and the Case desk) puts every case with its evidence, your watch words, starred cameras, saved places, layers and other settings into one ZIP. "Load from a file" in Settings puts it back, also on another device: you choose what to take, a newer case is never written over, and lists are joined with those that are there. What suits only one device, such as “Save data”, the level of detail in the Universe or 3D mountains, stays as it is on each. Keys and the relay address come along only if you ask for it, locked with a passphrase. Highbrow says when changes have not been copied for two weeks; you can choose another time.
- **Deleted by mistake:** what you delete from a case, and whole cases, stay in the Bin for 30 days.
- **iPhone and iPad:** Safari can delete a site's data after about a week without a visit. Adding Highbrow to the home screen (Share, then Add to Home Screen) prevents that. The home-screen copy has its own storage, so save everything to a file in Safari and load it there. It needs iOS 16.4 or newer.
- **Clearing the map:** each thing shown has a button along the top of the map. Press it to hide that layer and again to bring it back; Hide all takes everything away at once. To let go of something you selected, press it again, press an empty spot, or use Escape or the Close on its card. Hide panels leaves only the map. Reset map brings back the whole globe, the panels and the usual layers, and the globe button on the map only the view.
- **Your way of reading:** Settings has miles, feet and Fahrenheit instead of kilometres and Celsius, and a light look instead of the dark one, always or when the device has it. Maps, the graph and pictures of the sky stay dark.
- **Newer versions:** Highbrow says when one is ready, and Settings keeps a mark until you press Reload. At the end of Settings you see which version is running and can look for a newer one. Files that did not change are not loaded again.
- **Where you were:** opened within a day, the app returns to the last screen. Back closes an open window first.
- **Without a connection:** after one visit the site opens offline, with the last copies of the data for every screen you have opened. Live layers, map pictures and lookups need a connection.

## Limits

- The cameras you can watch are only those that their owners publish for everyone: road authorities, cities, parks, volcano observatories and ocean buoys. Doorbells, private cameras and cameras that merely lack a password are left out on purpose. Live video comes from California, Colorado, Delaware, Indiana, Iowa, Maryland, Minnesota, Missouri, West Virginia and Seattle, from Thailand, Semarang in Indonesia, Keelung in Taiwan and the motorways of Luxembourg, and from public bodies with a live channel, such as Japan's river offices; London sends short clips; the others send pictures. New York State, Virginia, South Carolina and Wisconsin have live video too, but their terms ask for permission or conditions first, so they are left out. Once a day every stream is asked whether it is on. One that is off is not counted as live video, though it can still be tried, and one that stops in between says so. The pictures are looked at once a day too: cameras that show an error, a sign saying that there is no picture, nothing but black by day, or a picture older than a week are left out, and a picture older than a day says so. A new picture is fetched as often as its owner makes one, from every ten seconds in New York to every ten minutes. Cameras that may only be watched on the page of their owner, such as some in national parks, are shown with the way there, and one without an exact place says that it stands somewhere in its park.
- Live ships are shown for the northern Baltic only, from Finland's open data. Other seas need a paid or registered feed. Civil aircraft need the relay. Their first source answers 500 questions a day, so the map asks it every 45 seconds, moves the aircraft on by speed and heading in between, and turns to a second source when the first refuses. Nothing is made up in their place.
- Trains are those of Amtrak, VIA Rail, Brightline and Finland; goods trains and other railways are not shown. No-fly zones and airport delays are copies that can be hours old and are no help for planning a flight.
- Radio stations play straight from each station. Some no longer answer or do not let other sites play them, and for about half of them only the state or country is known. Street photos are those that people and towns have shared on Panoramax: many in France, fewer elsewhere.
- The front line in Ukraine is drawn by DeepState, a Ukrainian group; others draw some places differently. The incidents that harmed civilians come from Bellingcat's list, which ends in July 2025. GPS interference shows the last full day, measured by aircraft: no colour means no trouble or no aircraft.
- A site that is not on the phishing list is not proven safe. The list holds only the newest reports.
- Cameras and plate readers are mapped by volunteers. An empty road on the map is not proof that there are none, and a quiet route is quieter, not invisible.
- Crimes are shown only where officials publish them in a form a web page can read; much of the world does not. No dots does not mean safe, and more dots can simply mean that more is reported. They are reports and calls, not convictions, and come minutes to four months late. Places are rounded to a block, a crossing or the middle of an area. Calls about somebody's health are left out. This is no emergency service.
- Matches by name are marked as such. Check that it is the right person or company before you rely on one.
- Lookups send the thing you search for to the named source.

Use it for public information and lawful purposes. It does not look up private people's homes or phone owners.

## Tests

```sh
npm install
npx playwright install chromium
npm test                       # everything, with outside sources switched off
npm test -- cases relay        # only the files that start with these names
BROWSER=webkit npm test        # Safari's engine (also: firefox)
DAYS_AHEAD=60 npm test         # as if it were 60 days later
npm run lint                   # layout and common mistakes
node scripts/live.mjs          # asks every live source once (or only some: node scripts/live.mjs wind)
```

`tests/` holds one file per area. A file that fails is run once more by itself, because some checks measure speed and GitHub's machines are small. If it fails again, publishing stops, and GitHub sends the owner a mail.

## Libraries

The page needs no building: its libraries and fonts lie ready in `vendor/`, and `vendor/package.json` says from which packages and versions they come. To take a newer version:

```sh
npm install --prefix vendor --ignore-scripts --save-dev --save-exact three@latest
node scripts/vendor.mjs       # makes the files in vendor/ and the licence texts
npm test
```

`node scripts/vendor.mjs --check` says whether every file is still what comes out of the packages, and `--news` which library has a known fault or a newer version. For warnings by GitHub itself on the day a fault becomes known, switch on **Settings → Advanced Security → Dependabot alerts**.

Once a month GitHub may offer newer versions of the test tools and of the building blocks of the workflows, as a change under **Pull requests**. The site needs none of them, so an offer can wait. The tests run with the new versions by themselves: accept an offer (**Merge**) only when green ticks stand beside it, and close it when there is a red cross. Should publishing fail right after one was accepted, open it again and press **Revert**.

## Data credits

EUMETSAT, MeteoAlarm (CC BY), World Meteorological Organization, Copernicus Atmosphere Monitoring Service, OpenStreetMap contributors (ODbL; also the plate readers and cameras, which volunteers enter there, many of them through DeFlock), Panoramax contributors (photographer and licence with each photo), Amtraker (ODC-By), Radio Browser, FAA, US Department of Defense, OpenFreeMap, OpenMapTiles, Esri and Maxar imagery, Mapterhorn (elevation), NASA (GIBS, FIRMS, JPL, Images), NOAA, USGS, Smithsonian GVP, GDACS, WHO, UNHCR, UN OCHA, IFRC, World Bank, EFF Atlas of Surveillance (CC BY), OpenCelliD (CC BY-SA), TeleGeography Submarine Cable Map (CC BY-SA), NYC DOT, Caltrans, TfL, Austin, Fintraffic (CC BY), Iowa DOT, Maryland CHART, DelDOT, Seattle DOT, WSDOT, MnDOT, MoDOT, CDOT, INDOT, KDOT, NDOT, MDOT, ODOT (camera pictures courtesy of ODOT), NDDOT, SDDOT, WVDOT, ALDOT, iTIC Foundation and the Department of Highways of Thailand, City of Semarang, Keelung City, CITA Luxembourg, DGT Spain, eismoinfo.lt, DriveBC (contains information licensed under the Open Government Licence – British Columbia), City of Vancouver (contains information licensed under the Open Government Licence – Vancouver), Calgary, Toronto, Transport Department Hong Kong, NZTA, Vegagerðin (CC BY), US National Park Service, NOAA National Data Buoy Center, GeoNet (CC BY; with its sponsors NHC, Earth Sciences NZ, LINZ, NEMA and MBIE), IMF PortWatch, GDELT, OONI, IODA, CelesTrak, SatNOGS DB (CC BY-SA), adsb.lol (ODbL), adsb.fi, Wikidata, GLEIF, SEC, USAspending, OFAC, UN Security Council, UK Foreign Office (Open Government Licence), European Commission (CC BY), ICIJ, Have I Been Pwned, XposedOrNot, Tranco, HackerTarget, NHTSA, OSINT Framework, ransomware.live, abuse.ch, WRI Global Power Plant Database (CC BY), Safecast, d3-celestial, the catalogues and maps of the universe (ESA Gaia and Planck, HYG (CC BY-SA), OpenNGC (CC BY-SA), SDSS, DESI (CC BY), Solar System Scope (CC BY), DAMIT (CC BY), NASA Exoplanet Archive, VizieR, ATNF and others listed in [docs/SOURCES.md](docs/SOURCES.md)), Natural Earth, the US Department of State (borders), OurAirports, GeoNames, the police forces, cities and counties behind the Crime section (listed in [docs/SOURCES.md](docs/SOURCES.md)), and the news sites named on each item. Library licences are in `vendor/LICENSES.txt`.

[docs/SOURCES.md](docs/SOURCES.md) lists every source with its terms, and names the few whose terms need a decision before wider use.
