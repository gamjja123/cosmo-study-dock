# ⚓ Study Dock — 학기 항해를 위한 마감 항구

**Cosmo Hacks 2026 · College/University division · Theme: Tech for Student & Community Life**

> 마감이 몰린 학기, 무엇부터 배에 올릴지 알려주는 학생용 마감 항구.

## The problem

Students juggling assignments, exams, team projects and online lectures run into the same wall every semester:
a to-do list shows **what** is due, but not **what to start now**, **when to start it**, or **whether this week's
workload physically fits** into the hours they have. Online and cyber-university students feel this most —
lectures, reports and exams pile up on the same weeks with little structure around them.

## The solution

Study Dock treats each deadline as **cargo** waiting to be shipped:

| Feature | What it does |
|---|---|
| **정박 목록 (Dock list)** | Sorts every open task by a transparent **priority score** (importance × urgency from slack time) and shows the **latest start time** ("늦어도 12/27 21:00 시작") so you know when to begin. |
| **이번 주 부하 (Weekly load)** | Compares the remaining effort of everything due in the next 7 days with your **available hours per day** and flags `여유 / 빡빡 / 과부하` (ok / tight / overloaded) with plain-language advice. |
| **오늘 배에 태울 화물 (Today's cargo)** | Always includes overdue tasks and tasks whose latest start is today, then fills the rest of today's capacity in priority order. |
| **7일 항로 (7-day timeline)** | 7-day preview of deadlines with remaining effort chips. |
| **진행률 (Progress)** | Inline slider; progress reduces remaining effort, so priorities recompute as you work. |
| **ICS export** | One click → `.ics` calendar events from **latest start** to due, with an alarm at the start moment. |
| **Backup / restore** | JSON export and import; plus one-click sample data to try the dock immediately. |
| **100% local & private** | No account, no server, no tracking. Everything is stored in the browser's `localStorage` and works offline. |

Korean-first UI, responsive layout, keyboard-navigable form, skip link, `aria-live` status messages.

## How the engine works

All logic lives in [`engine.js`](engine.js) as pure functions (no DOM, no dependencies):

```
remaining(task)  = estHours × (1 − progress/100)
slack            = hoursLeft − remaining
urgency          = 3.0 (overdue) | 2.0 (slack ≤ 0) | 1.5 (slack ≤ 24h) | 1.2 (slack ≤ 72h) | 1.0
priorityScore    = importance(1–5) × 10 × urgency
latestStart      = due − remaining hours
weeklyLoad       = Σ remaining hours of open tasks due within 7 days   (vs capacity = hoursPerDay × 7)
```

`computeLoad` reports `ok / tight (>80%) / over (>100% or anything overdue)`.
`suggestToday` always picks overdue / must-start-today tasks, then fills today's capacity greedily by score.
`buildIcs` writes a standard RFC 5545 VEVENT per open task with a `VALARM` at the latest start time and escapes
user text properly.

## Tech stack

- **Vanilla HTML + CSS + JavaScript** — no framework, no build step, no runtime dependencies.
- `engine.js` is UMD-style (works in the browser and in CommonJS).
- `app.js` renders the DOM from state and persists to `localStorage` under `studydock.v1`.
- `tests/test.html` — a self-contained browser test runner with **50 assertions** on the engine
  (scoring, latest start, load thresholds, today's-cargo selection, validation, ICS escaping/dates, labels).

## Run it

```
# just open the file
open index.html

# or serve the folder
python3 -m http.server 8080   # → http://localhost:8080/
```

Tests: open `tests/test.html` in a browser — it prints `50 / 50 passed — ALL PASS`.

## Try it online

- GitHub Pages: https://gamjja123.github.io/cosmo-study-dock/ *(enabled by the repo owner)*
- Instant static preview (no build): https://raw.githack.com/gamjja123/cosmo-study-dock/main/index.html
- Tests: https://raw.githack.com/gamjja123/cosmo-study-dock/main/tests/test.html

Screenshots are in [`docs/screenshots/`](docs/screenshots) (dock view, 7-day timeline, 50/50 engine tests).

## Project structure

```
index.html        화면 구조 (한국어 UI)
styles.css        harbor-night 테마, 반응형
engine.js         순수 함수: 점수, 최신 시작 시각, 주간 부하, 오늘의 화물, 검증, ICS
app.js            상태 + 렌더링 + localStorage + 파일 내보내기/가져오기
tests/test.html   엔진 단위 테스트 44개 (브라우저에서 실행)
assets/icon.svg   닻 아이콘
docs/screenshots  데모용 스크린샷
```

## AI disclosure

Built during the Cosmo Hacks 2026 submission window (December 26, 2026). An AI coding assistant
(Pickle) was used to help write the code, tests and documentation; the entrant reviewed the logic,
ran the tests and the app in the browser, and is responsible for the submission. The engine is
deliberately small and readable so every rule can be checked by hand (see `tests/test.html`).

## Known limitations / next steps

- Data stays on one device by design; team or study-group sharing would need an optional sync layer.
- ICS alarms rely on the student's calendar app honouring `VALARM` notifications.
- Planned: repeating weekly study blocks, grade-weighted importance, and a shared "harbor board" for study groups.
