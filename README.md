# StudyScroll

A study app you scroll like TikTok. One card per screen, swipe up for the next. It works offline, needs no account, and keeps everything on your phone.

It comes with 481 cards: CompTIA Security+ (written for **SY0-801**, the current exam), networking fundamentals and network security.

> **Taking SY0-701 instead?** It stays available in English until June 11, 2027. Most of this material applies to both exams, but the cards follow the 801 objectives, so check the 701 objectives for topics that 801 dropped.

## Run it on your computer

You need [Node.js](https://nodejs.org). There is nothing to install or build. In this folder, run:

```
node serve.mjs
```

Open <http://localhost:5180>. In Chrome or Edge, press F12 and pick a phone from the device toolbar to see it at phone size. On a keyboard, the up and down arrows move, 1 to 4 pick an answer, and space flips a flashcard.

Opening `index.html` by double-clicking won't work, because browsers block apps like this from loading files that way.

## Put it online for free

This copy is live at <https://kingbob6272.github.io/studyscroll/>. After changing anything, publish it again from this folder (it needs the GitHub CLI, `gh`, signed in):

```
powershell -ExecutionPolicy Bypass -File scripts\deploy-pages.ps1
```

To host your own copy instead, your phone needs an `https://` address to install the app and use it offline. Either of these gives you one.

**Netlify (quickest, no Git needed)**
1. Go to <https://app.netlify.com/drop>.
2. Drag this whole folder onto the page.
3. Sign up when asked, so the site stays online.

**GitHub Pages**
1. Create a new public repository on GitHub, for example `studyscroll`.
2. Choose **uploading an existing file** and drag in everything inside this folder. `index.html` must end up at the top level.
3. Open **Settings → Pages**, choose **Deploy from a branch**, then `main` and `/ (root)`, and save.
4. After a minute or two, it's live at `https://YOUR-NAME.github.io/studyscroll/`.

To update the app later, upload the changed files again. Your phone fetches the new version in the background and shows it the next time you open the app.

## Add it to your home screen

**iPhone or iPad:** open the address in **Safari**, tap **Share** (it may be under the **•••** button), then **Add to Home Screen**.

**Android:** open the address in **Chrome**, tap the **⋮** menu, then **Add to Home screen** or **Install app**.

Open it once while you're online. After that it works with no signal.

On iPhone, install it before you start studying. The home screen app keeps its own data, so a streak you start in Safari doesn't carry over.

## How it works

**Review schedule.** A card you miss comes back within the next 5 to 10 cards. Get it right again and it returns in about 10 minutes, then 1 day, 3 days, 7 days and 21 days. A card you get right the first time starts at 1 day. Miss it at any point and it goes back to the start. If you've run out of new and due cards, the feed keeps going with early repeats, choosing the ones you know best least often.

**Variety.** The same type of card never appears more than twice in a row, unless every topic you have on contains only one type.

**Daily goal.** Answered questions and graded flashcards count. Quick facts and skipped cards don't.

**Streak.** Days follow your phone's own clock and time zone. Every 7 days of streak earns a freeze, and each fully missed day uses one automatically. If you miss more days than you have freezes, the streak ends and you keep the freezes.

## Add your own cards

**In the app:** go to **Topics → Add your own cards** and paste in one of these. Imported cards get their own on/off switch.

Two columns, which become flashcards. You can copy these straight from a spreadsheet:

```
What does a hub do?,Repeats every frame out of every port
What is a VLAN?,A separate network made in software
```

CSV with a header row. Separate the answers with `|`:

```
topic,type,question,answers,correct,explanation
Linux,mcq,Which command changes file permissions?,chmod|chown|ls|pwd,chmod,chmod sets read/write/execute bits.
Linux,flashcard,What does sudo do?,,Runs a command as another user,
```

JSON:

```json
[
  {
    "topic": "Linux",
    "type": "mcq",
    "question": "Which command changes file permissions?",
    "answers": ["chmod", "chown", "ls", "pwd"],
    "correct": "chmod",
    "explanation": "chmod sets read/write/execute bits."
  }
]
```

The types are `mcq`, `flashcard`, `fact`, `scenario`, `acronym` and `port`. Pasting the same question again updates the card and keeps its history.

**In the built-in bank:** add a line to `data/cards.json`, giving it an `id` no other card uses. Keep an `id` the same once you've studied the card, because your progress is stored under it. An acronym card can also have `"accept": ["Another Correct Expansion"]` for typed answers. Then check your work:

```
node --test
```

This checks the cards for mistakes, such as a duplicate id or a correct answer that isn't in the list, and tests the scheduler and streak rules.

## Files

| Path | What it is |
| --- | --- |
| `data/cards.json` | Topics and cards |
| `js/feed.js` | The swipe feed and card types |
| `js/scheduler.js` | Spaced repetition and card mixing |
| `js/streak.js` | Streak, freeze and date rules |
| `js/import.js` | Reads pasted JSON and CSV |
| `js/views/` | Topics, Stats and Settings screens |
| `js/store.js` | Saves to localStorage |
| `sw.js`, `manifest.json` | Offline use and installing |
| `tests/` | Automated checks |
| `scripts/deploy-pages.ps1` | Publishes to GitHub Pages |

If you add a new `.js` or `.css` file, list it in `sw.js` too, or it won't be available offline.

StudyScroll is an independent study aid. It isn't affiliated with or endorsed by CompTIA.
