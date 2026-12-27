# Quizzes for group sessions

A leader can run random questions or put together an exact quiz, save it, reuse it and share it. Sessions themselves are covered in [Group sessions](group-sessions.md).

```mermaid
flowchart LR
  S[Run a session form] -- "topics, lists, levels, number of each type" --> D[Deal random questions]
  D --> E[Quiz questions screen]
  M[My quizzes] -- "Edit / Build a quiz" --> E
  L["Shared link (#quiz=...)"] --> E
  P[Past session's results] -- "Save questions as a quiz" --> E
  E -- Save --> M
  E -- Share --> L
  E -- "Use quiz" --> S
  M -- Use --> S
  S -- "Start session" --> DB[(create_session)]
```

## Using it
- **Random questions:** on **Run a session**, tick topics, any of your lists and the exact levels to include, and set how many Name it, Find it and Type it questions to ask. The form says how many places fit. **Start session** draws them at once, easiest type first.
- **Topics and lists add up**, and levels apply to both. Ticking the first list while every topic is on turns the topics off, because the list would add nothing.
- **See and edit questions** shows the draw. **Shuffle** swaps one question for a random unused place, asked the same way. **Replace** picks the new place yourself. You can also change a question's type, remove it, or add places by topic, list, level or name.
- **Shuffle's choices** come from the topics, lists and levels the quiz was drawn from. A shared or hand-built quiz uses the topics and levels its questions already have.
- **My quizzes** holds saved quizzes on this phone, included in the [progress backup](progress-backup.md). Changes stick only when you tap Save. Leaving with unsaved changes keeps them under **Not saved yet** until the app closes.
- **Sharing** sends a link that holds the whole quiz. Nothing is stored online and it doesn't expire. Later edits don't reach people who already have it. On an iPhone, links open in the browser, not the home screen app, so copy the link and paste it into **My quizzes** there.

## Limits
- 5 to 50 questions to run a session; a smaller quiz can still be saved.
- Each place is asked once per quiz, because the server matches answers to questions by place.
- Points go by level only, whatever the type, so everyone in a session has the same total.
- A place that has been renamed or removed since is left out when a quiz opens, and the screen says so.

## Link format
`#quiz=1.<number of questions>.<name>.<question>.<question>...` Each question is `n` (Name it), `f` (Find it) or `t` (Type it), then the place id: `ftsushima-strait`. The leading `1` is the format version. The count catches links a chat app has cut short. Everything read from a link is checked, and names are only ever shown as plain text.

## Mixed types on the server
`quiz_sessions.question_modes` ([`supabase/session_modes.sql`](../supabase/session_modes.sql)) holds one type per question. It's sent only when a quiz mixes types, so single-type sessions use the same database call as before. App versions before v1.65.0 ignore it and ask every question the quiz's most common way; the menu's Update banner fixes that.

## Code
| Part | Job |
|---|---|
| `sessions/quizPlan` | The rules: which places fit, dealing, shuffling one, limits, what a session sends. No screens or storage. |
| `sessions/quizLink` | Quiz to link and back. |
| `storage/QuizStore` | Saved quizzes on this device. |
| `modes/QuizBuilder` | Ties those to the screens; holds the quiz being edited and the one lined up for a session. |
| `ui/QuizEditView`, `PlacePickView`, `QuizListView`, `stepper` | Quiz questions, choosing places, My quizzes, the number control. |
