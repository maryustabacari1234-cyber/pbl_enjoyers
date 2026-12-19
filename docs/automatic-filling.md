# Automatic filling

When a spot is open, the app finds the best volunteer for it. The manager decides how much it may do on its own.

## The three modes

Set per event, under Edit event, Automatic filling.

| Mode | What happens |
| --- | --- |
| Off | Nothing automatic. The manager fills gaps with Find people, as before. |
| Suggest changes for me to approve | The dashboard shows the best change for every open spot. The manager presses Approve, or Another option to get the next best. Nothing changes without approval. |
| Fill urgent gaps by itself, suggest the rest | Gaps that are under way or start within 2 hours are filled at once and the manager is told (a green "Filled automatically" box and a pop-up). Later gaps still wait for approval. |

Everyone placed by the app, automatically or by an approved suggestion, sees "You have been added to ..., can you come?" in their own app. "I'll be there" confirms. "I can't" frees the spot again, the app never proposes that person for that spot again, and in automatic mode it immediately looks for the next best person. The manager sees "Placed for you, asked to confirm" next to them until they answer.

Rejected changes, volunteers removed by an organizer and volunteers who cancelled are remembered, so the app never offers them again for the same spot.

## The algorithm: constraint programming

Filling gaps is a classic constraint satisfaction and optimisation problem, so the planner (`shared/planner.js`) is written as one.

**Variables.** One per open spot. A shift that needs 2 more people gives 2 variables. A volunteer more than 30 minutes late to a shift under way also gives a variable: late people still count as coming, so without this a shift with three people an hour late would look fully staffed. Such a spot is worth half an empty one, since they may still arrive. Filling it marks them as not having come, like a manual Replace, and Undo next to their name restores them if they turn up.

**Domains.** The volunteers who may take that spot. Hard constraints remove everyone else:

- approved for the event
- not already on that shift
- no clash with their other shifts, in this event or any other (same email)
- available for the whole shift, according to what they told us
- not out sick or a no-show the same day
- not rejected for this spot by the manager, and not someone who said no or was removed

**Constraints between variables.** A volunteer takes at most one spot per shift, and never two shifts that overlap.

**Objective.** Maximise the total score of all chosen volunteers. Urgent spots count 1000 times more than later ones, and leaving a spot empty costs more than any choice, so the plan always fills the most urgent gaps first. The score balances both sides:

| For the volunteers | For the manager |
| --- | --- |
| +40 asked for this post | +30 already on site today (for gaps starting within 2 h) |
| −4 per hour already worked (a fair share) | +12 has done this post before |
| −25 more than 6 hours in a row without a break | +10 already at this post right before or after |
| −50 more than 10 hours that day | −30 per missed shift, ± stars from organizers |

Every suggestion shows these reasons in words ("Asked for Food tent", "Already on site today"), with the drawbacks in yellow ("Would work 8 h in a row"), so the manager can see why it was chosen.

**Search.** Depth-first search with the standard constraint programming techniques:

- *fail first*: always decide the spot with the fewest candidates left
- *best value first*: try the highest-scoring volunteer first, so the first complete plan is already the greedy one
- *forward checking*: once a volunteer is used, they leave the candidate lists of every overlapping spot
- *branch and bound*: a branch is dropped when even its best possible remaining choices cannot beat the best plan found so far
- a limit on the number of steps, so the answer always comes instantly; if the search is cut short it still returns the best plan found

Why this matters: picking the best person for each gap one at a time (greedy) can block a later gap. If Ann fits both gaps but Ben only the first, greedy gives Ann the first gap and leaves the second empty. The search gives Ben the first and Ann the second, so both are filled. This exact case is a test in `test/planner.test.js`.

**Speed.** 80 open spots among 120 volunteers take about 0.3 seconds.

## Swaps when nobody is free

When a spot has no candidate at all, the planner looks for a swap:

1. **Move and refill.** Someone already planned for a later shift that has not started moves to the gap, and a free volunteer takes their later shift. Both spots end up filled.
2. **Move the gap later.** If nobody can take the later shift either, but the gap is urgent and the later shift is more than 3 hours away, the person moves anyway and the later spot is left open, with hours left to fill it. Shown in yellow: "Leaves Parking open, 5 h ahead, to fill later".

A swap costs points: moving someone who chose their shift is a small imposition, and more so if they asked for that post. So a free volunteer is always preferred, and a swap is only proposed when it is worth it. Nobody who has checked in, dropped out or been marked a no-show is ever moved. Someone moved by a swap who says "I can't" goes back to their old shift if that spot is still free.

## Was a full constraint solver needed?

We looked at general constraint solvers (Google OR-Tools CP-SAT, MiniZinc, the JavaScript solver in `javascript-lp-solver`):

| | A general solver | Our own search |
| --- | --- | --- |
| Optimal answers | Yes, proven | Optimal within the step limit; in practice for event-sized problems |
| Runs in the browser and on Vercel | CP-SAT needs Python or native code; others are heavy | Yes, plain JavaScript shared by server and browser |
| Explains each choice | Hard to get from the model | Every choice comes with its reasons |
| New dependency to maintain | Yes | No |

An event has tens of shifts and up to a few hundred volunteers. That is small enough for a focused search to find the best plan in well under a second. A general solver would only pay off for planning a whole season's schedule from scratch, with rules such as "everyone gets at least 2 shifts". The model above maps directly onto CP-SAT if that is ever needed: the same variables, constraints and weights.

## When it runs

- After every change that can open a gap: a cancellation, "Something came up", a no-show, a removal, more people needed.
- Once a minute while the server runs, because gaps also become urgent just by time passing.
- When an organizer has the dashboard open, which also covers hosting where no server keeps running between requests (Vercel).

## Limits

- Volunteers only learn about a placement when they open the app. For urgent gaps the score favours people who are already on site today, and the manager is told at once and can phone them. Text messages or push notifications would close this gap.
- Availability counts only when volunteers gave times. Someone who wrote it in their own words (for example "evenings only") is never placed automatically until an organizer sets the times.
