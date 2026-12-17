# 📈 Bull Market: classroom business trivia

A Kahoot-style live quiz game. The projector shows the questions, a QR code and a live leaderboard. Students scan the code, pick a nickname and a farm-animal character, and answer on their phones.

**Free to host. No accounts for students. No server to run.**

---

## Put it online (one time, about 5 minutes)

1. **Get a free GitHub account** at <https://github.com> (skip if you already have one).
2. **Create a repository.** Click **+** (top right) → **New repository**.
   - Name: `bull-market` (any name works; it becomes part of the link)
   - Set it to **Public** → **Create repository**
3. **Upload the files.** On the new repo page, click **"uploading an existing file"**.
   Unzip `bull-market.zip`, open the `bull-market` folder, select **everything inside it**
   (`index.html`, `play.html`, and the `css`, `js`, `vendor`, `fonts` folders), and drag it all onto the page.
   Click **Commit changes**.
4. **Turn on GitHub Pages.** Go to **Settings** → **Pages**. Under *Build and deployment*, choose
   **Source: Deploy from a branch**, **Branch: `main`**, folder **`/ (root)`** → **Save**.
5. Wait 1–2 minutes and refresh. Your game's address appears at the top of that page:

   **`https://YOUR-USERNAME.github.io/bull-market/`**

Bookmark that link on the classroom computer. That's the whole setup.

---

## Running a game in class

1. On the classroom computer, open your link → **Host a game on this screen**. Press **F** for fullscreen.
2. Students scan the QR code (or go to `…/play.html` and type the 4-letter code).
3. Players appear in the lobby as they join. **Click a name to remove it** if a nickname isn't appropriate.
4. Click **Topic** to choose chapters from Kay, Edwards & Duffy's *Farm Management* (pick one, several, or all), or keep the **General business mix**. Then set the number of questions and the timer and click **Start game**. Your topic choice is remembered for next time.
5. Students can **switch their answer** any time before the clock runs out. Only their final answer counts, and the speed bonus is based on when they locked in that final answer. When everyone has answered, the clock drops to 5 seconds as a last chance to switch (or press **Skip**). Press **Space** (or click **Next**) to move on.
6. **💀 Sudden Death finale (optional):** tick the box in the lobby. After the last question, every student gets 60 seconds of rapid-fire general trivia on their phone. On the big screen each player is a combine harvesting a field. A right answer drives it forward one row. A wrong answer makes it sputter smoke, drops it back a row, and costs a short pause. First to the 🏁 gets +500 (2nd +300, 3rd +200, any other finisher +100), and everyone earns 100 points per row reached.

| Key | Action |
|---|---|
| **Space / Enter / →** | Start · Skip · Next |
| **F** | Fullscreen |
| 🔊 button | Sound on/off |

**Good to know**
- Keep the host tab open during the game. If it gets refreshed by accident, it reopens the same room and phones reconnect on their own, with scores kept.
- Students who join late jump right in. Students whose phone sleeps or refreshes rejoin automatically with their score.
- The QR code and join code stay in the corner of the screen all game.
- Phones can use school Wi-Fi, home Wi-Fi, **or** cellular data. Same network as the projector is fine.

### Question types
- **Multiple choice / True-False**: faster correct answers earn more (500–1,000), plus streak bonuses 🔥.
- **Closest guess** 🎯: type a number; the closer you are, the more points, plus +200 for the closest guess.
- **Word Market** 🔤: a Wordle-style round with a business clue and 6 tries. The big screen shows everyone's colored grids live (letters stay hidden).

Each game draws randomly from the pool and avoids repeating questions from your recent games.

---

## Customize it

You can edit files right on GitHub: open a file → ✏️ pencil icon → edit → **Commit changes**. The site updates in about a minute.

- **`js/chapters.js`**: the chapter question pools (Ch 1–22, about 10 questions each, plus chapter Word Market words). They're written from each chapter's main topics, so review them and adjust wording to match your lectures.
- **`js/questions.js`**: the General business mix questions and Word Market words, with instructions at the top. Add, delete, or reword freely.
- **`SUDDEN_DEATH_POOL`** (bottom of `js/questions.js`): the quick trivia used in Sudden Death.
- **`js/config.js`**: game title, default timer lengths, number of questions, Sudden Death length and finish line (10 rows by default), blocked nickname words.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| "No game found with code…" on phones | Check the code on screen. Make sure the host page is still open. |
| Phones can't connect at all | The network must allow Google's Firebase (`*.firebaseio.com`). Nearly all do; if a school filter blocks it, try cellular data or ask IT to allow it. |
| Site shows 404 right after setup | GitHub Pages can take a few minutes on the first publish. |
| A student shows as faded/grey | Their phone disconnected. It rejoins automatically when they reopen the page. |

## How it works (for the curious)
It's a static website. The host browser runs the game. Phones and the host pass small messages through a free Google **Firebase Realtime Database** (project `bull-market-game`), over an ordinary secure web connection, so it works on any network. Players sign in anonymously behind the scenes (no accounts), and the database rules only allow access inside game rooms. Message mailboxes are emptied as they're read; nothing about students is kept. The free Firebase "Spark" plan allows about 100 devices connected at once, plenty for a class.

Firebase settings live in `js/firebase-config.js`. Libraries (Firebase, a QR generator, canvas-confetti) and the Nunito font are bundled in the repo.
