<p align="center"><img src="docs/hero.svg" alt="Hackathon board" width="100%"></p>

One page that tells our team what to enter, what is due next and which finals clash. It has 49 hackathons: offline ones around Mumbai and Pune, big online ones, and a few worth travelling for.

![The board](docs/board.png)

## What it does

| | |
|---|---|
| **Live time** | Countdowns move by themselves. Passed deadlines close, and the to-do steps change with the day. |
| **New every day** | A daily search adds new hackathons to `events.json`. They carry a **New** label for 4 days and have their own filter. |
| **Live team** | Someone marks an event, ticks a task or writes a note, and everyone else sees it in about 5 seconds. |
| **Clashes** | Overlapping finals, and deadlines that fall during a final. |
| **Calendar** | A timeline of finals and a month view of every stage. |
| **Details** | Stages, checklist, travel and team notes for each main event. |
| **Search** | 23 more places to find hackathons, and a button to add your own. |

## Put it online

1. On [Vercel](https://vercel.com/new), import this repo and press **Deploy**. Leave every setting as it is.
2. The page now works, with choices saved in each person's own browser.

### Switch on team sharing

1. In the Vercel project, open **Storage** and connect an **Upstash Redis** database (the free one is enough). Vercel adds its keys for you.
2. Open **Settings, Environment Variables** and add `TEAM_CODE` with a long code only your team knows.
3. **Redeploy**, because Vercel applies new settings only then.
4. Everyone opens the site, presses **Connect team** and types the code once.

The keys and the code stay on the server. Without the code, nobody can read or change your choices and notes.

## Change the events

The first events are in `index.html`, under `const E=[`, one per line. New ones go into `events.json` through the checker:

```bash
node tools/add.mjs --list        # what is already on the board
node tools/add.mjs found.json    # check and add
```

`found.json` holds `{ "events": [...], "updates": {...} }`. One event looks like this:

```json
{ "id": "short-name", "n": "Name 2027", "c": "College, area, city", "w": "near",
  "dl": "2027-01-15T23:59", "dt": "Register by", "a": "2027-02-12", "b": "2027-02-13",
  "p": "₹1 lakh", "pv": 100000, "f": "Free", "t": "2 to 4",
  "y": "One or two plain sentences: what it is and anything to watch for.", "u": "https://event-page",
  "m": [["Idea deck", "2027-01-20"]], "k": ["Idea deck", "College ID"] }
```

`w` is `near` (Mumbai to Pune), `online` or `far`. `dl` is the last moment to apply, in Indian time. `a` and `b` are the first and last day of the final; leave both out if unknown. `m` (stages) and `k` (checklist) are optional. An update changes an event already there: `"updates": { "loop": { "dl": "2027-01-18T23:59", "why": "Extended, says the Unstop page" } }`.

Commit the change, and open pages reload with it after Vercel finishes deploying.

## Run it on your computer

```bash
python dev_server.py   # opens http://localhost:8080
npm test               # checks the shared storage (needs Node 20+)
```

## Good to know

- Dates were checked on 26 December 2026 from event pages and listing sites, and some sources disagree. **Confirm on the event page before you register.**
- New hackathons are found by a daily search and checked for duplicates, past dates and broken links before they are added. It can still miss some, or copy a wrong date from a listing.
- This repo and the site are public, so anyone can see the events marked as entered in the code. Shared notes and ticks need the team code.
- If two people edit the same event in the same few seconds, the last save wins.

## Files

```
index.html           the whole page
events.json          events found by the daily search
tools/add.mjs        checks and adds events
api/state.js         shared storage, keys stay on the server
tests/               11 tests: shared storage and the event checker
dev_server.py        run it locally
vercel.json          hosting settings
```
